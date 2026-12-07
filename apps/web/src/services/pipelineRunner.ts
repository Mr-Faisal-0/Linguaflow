import type {
  GlossaryEntry,
  HardwareCapabilities,
  InstalledModelRecord,
  LinguaflowError,
  ModelCatalogEntry,
  ProcessingStage,
  SubtitleCue,
  SubtitleTrack,
  TranslationJob,
} from '@linguaflow/contracts';
import {
  applyGlossaryToTranslatedText,
  protectGlossaryAndEntities,
  refineTranslationPunctuation,
  restoreGlossaryPlaceholders,
} from '@linguaflow/glossary-core';
import { getLanguageByCode } from '@linguaflow/language-registry';
import {
  normalizeCueIndices,
  segmentTranscriptToTimedSubtitles,
  wrapSubtitleLines,
} from '@linguaflow/subtitle-core';
import {
  makeTranslationMemoryKey,
  selectTranslationRoute,
} from '@linguaflow/translation-routing';
import {
  lookupTranslationMemory,
  saveTranslationMemoryRecord,
  upsertJob,
} from '@/storage/db';
import { aiClient } from '@/services/aiClient';
import {
  chunkAndAnalyzeAudioVad,
  extractAudio16kMono,
  inspectMediaFile,
} from '@/services/mediaProbe';

export interface PipelineCallbacks {
  onJobUpdate: (job: TranslationJob) => void;
  onStatusDetail?: (detail: string) => void;
  onModelAutoCached?: (model: ModelCatalogEntry, device: string) => void;
}

const activeCancellations = new Map<string, { cancelled: boolean; paused: boolean }>();

export function cancelActivePipeline(jobId: string): void {
  const ctrl = activeCancellations.get(jobId);
  if (ctrl) ctrl.cancelled = true;
}

export function pauseActivePipeline(jobId: string): void {
  const ctrl = activeCancellations.get(jobId);
  if (ctrl) ctrl.paused = true;
}

function getModelLangArgs(
  model: ModelCatalogEntry,
  sourceLang: string,
  targetLang: string,
): { srcLangCode?: string; tgtLangCode?: string } {
  const srcInfo = getLanguageByCode(sourceLang);
  const tgtInfo = getLanguageByCode(targetLang);

  if (model.id.startsWith('m2m100')) {
    return {
      srcLangCode: srcInfo?.m2mCode ?? sourceLang,
      tgtLangCode: tgtInfo?.m2mCode ?? targetLang,
    };
  }
  if (model.id.startsWith('nllb')) {
    return {
      srcLangCode: srcInfo?.nllbCode,
      tgtLangCode: tgtInfo?.nllbCode,
    };
  }
  return {};
}

function inferProbableSourceLangFromText(sampleText: string, targetLanguage: string): string {
  if (/[\u0900-\u097F]/.test(sampleText)) return 'hi';
  if (/[\u0980-\u09FF]/.test(sampleText)) return 'bn';
  if (/[\u0B80-\u0BFF]/.test(sampleText)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(sampleText)) return 'te';
  if (/[\u0A80-\u0AFF]/.test(sampleText)) return 'gu';
  if (/[\u0C80-\u0CFF]/.test(sampleText)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(sampleText)) return 'ml';
  if (/[\u0A00-\u0A7F]/.test(sampleText)) return 'pa';
  if (/[\u0600-\u06FF]/.test(sampleText)) return 'ar';
  if (/[\u0590-\u05FF]/.test(sampleText)) return 'he';
  if (/[\u3040-\u30FF]/.test(sampleText)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(sampleText)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(sampleText)) return 'zh';
  if (/[\u0400-\u04FF]/.test(sampleText)) return 'ru';
  if (/[\u0370-\u03FF]/.test(sampleText)) return 'el';
  if (/[\u0E00-\u0E7F]/.test(sampleText)) return 'th';
  if (/[äöüßÄÖÜ]/.test(sampleText)) return 'de';
  if (/[éèêëàâçùûîïœ]/i.test(sampleText)) return 'fr';
  if (/[ñ¿¡áíóúü]/i.test(sampleText)) return 'es';
  return targetLanguage.toLowerCase() === 'en' ? 'de' : 'en';
}

async function translateTextsWithCacheAndGlossary(params: {
  texts: string[];
  sourceLang: string;
  targetLang: string;
  translationModel: ModelCatalogEntry;
  glossary: readonly GlossaryEntry[];
  enableGlossary: boolean;
  enablePunctuationRefinement: boolean;
  preferWebGpu: boolean;
  strictOfflineMode: boolean;
}): Promise<{ outputs: string[]; matchedTermsList: string[][]; device: 'webgpu' | 'wasm' }> {
  const {
    texts,
    sourceLang,
    targetLang,
    translationModel,
    glossary,
    enableGlossary,
    enablePunctuationRefinement,
    preferWebGpu,
    strictOfflineMode,
  } = params;

  const finalOutputs: string[] = new Array(texts.length).fill('');
  const matchedTermsList: string[][] = texts.map(() => []);
  const misses: Array<{ idx: number; maskedText: string; protectedSeg: ReturnType<typeof protectGlossaryAndEntities> }> = [];

  for (let i = 0; i < texts.length; i++) {
    const raw = texts[i] ?? '';
    const tmKey = makeTranslationMemoryKey(sourceLang, targetLang, translationModel.id, raw);
    const cached = await lookupTranslationMemory(tmKey);
    if (cached) {
      let text = cached.translatedText;
      if (enableGlossary) {
        const applied = applyGlossaryToTranslatedText(text, glossary, sourceLang, targetLang);
        text = applied.text;
        matchedTermsList[i] = applied.matchedTerms;
      }
      finalOutputs[i] = wrapSubtitleLines(text, 42);
      continue;
    }

    const protectedSeg = enableGlossary
      ? protectGlossaryAndEntities(raw, glossary, sourceLang, targetLang)
      : { maskedText: raw, placeholders: [] };
    misses.push({ idx: i, maskedText: protectedSeg.maskedText, protectedSeg });
  }

  let deviceUsed: 'webgpu' | 'wasm' = 'wasm';
  if (misses.length > 0) {
    const langArgs = getModelLangArgs(translationModel, sourceLang, targetLang);
    const res = await aiClient.translateBatch({
      repoId: translationModel.repoId,
      texts: misses.map((m) => m.maskedText),
      srcLangCode: langArgs.srcLangCode,
      tgtLangCode: langArgs.tgtLangCode,
      preferWebGpu,
      strictOfflineMode,
    });
    deviceUsed = res.device;

    for (let j = 0; j < misses.length; j++) {
      const miss = misses[j]!;
      const rawSource = texts[miss.idx] ?? '';
      let translated = res.translations[j] ?? rawSource;

      const restored = restoreGlossaryPlaceholders(translated, miss.protectedSeg);
      translated = restored.text;
      const postMatches: string[] = [...restored.matchedTerms];

      if (enableGlossary) {
        const post = applyGlossaryToTranslatedText(translated, glossary, sourceLang, targetLang);
        translated = post.text;
        for (const t of post.matchedTerms) {
          if (!postMatches.includes(t)) postMatches.push(t);
        }
      }

      if (enablePunctuationRefinement) {
        translated = refineTranslationPunctuation(translated, rawSource, targetLang);
      }

      const tmKey = makeTranslationMemoryKey(sourceLang, targetLang, translationModel.id, rawSource);
      await saveTranslationMemoryRecord({
        key: tmKey,
        sourceLang,
        targetLang,
        sourceText: rawSource,
        translatedText: translated,
        modelId: translationModel.id,
        hitCount: 1,
        createdAt: Date.now(),
        lastUsedAt: Date.now(),
      });

      matchedTermsList[miss.idx] = postMatches;
      finalOutputs[miss.idx] = wrapSubtitleLines(translated, 42);
    }
  }

  return { outputs: finalOutputs, matchedTermsList, device: deviceUsed };
}

function classifyError(err: unknown): LinguaflowError {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('unsupported file') || lower.includes('unable to extract audio')) {
    return {
      category: 'UNSUPPORTED_FORMAT',
      message: msg,
      recoverable: false,
      suggestion: 'Convert the media to MP4, WEBM, MP3, or WAV, or allow FFmpeg.wasm fallback while online.',
    };
  }
  if (lower.includes('offline') || lower.includes('local_files_only') || lower.includes('network')) {
    return {
      category: 'MODEL_NOT_INSTALLED',
      message: msg,
      recoverable: true,
      suggestion: 'Install the required ASR and translation models in Model Library while connected.',
    };
  }
  if (lower.includes('memory') || lower.includes('oom') || lower.includes('allocation')) {
    return {
      category: 'OUT_OF_MEMORY',
      message: msg,
      recoverable: true,
      suggestion: 'Switch Quality Profile to FAST (Whisper Tiny + OPUS-MT) in Settings.',
    };
  }
  return {
    category: 'RUNTIME_FAILURE',
    message: msg,
    recoverable: true,
    suggestion: 'Retry the job or inspect Diagnostics for WebGPU/WASM availability.',
  };
}

export async function runMediaTranslationPipeline(params: {
  job: TranslationJob;
  file: File;
  installedModels: readonly InstalledModelRecord[];
  glossary: readonly GlossaryEntry[];
  hardware?: HardwareCapabilities;
  callbacks: PipelineCallbacks;
}): Promise<TranslationJob> {
  const { file, installedModels, glossary, hardware, callbacks } = params;
  const ctrl = { cancelled: false, paused: false };
  activeCancellations.set(params.job.id, ctrl);

  let currentJob: TranslationJob = {
    ...params.job,
    status: 'RUNNING',
    stage: 'INSPECTING',
    progress: 2,
    updatedAt: Date.now(),
  };

  const emitUpdate = async (patch: Partial<TranslationJob>, detail?: string) => {
    currentJob = {
      ...currentJob,
      ...patch,
      updatedAt: Date.now(),
    };
    await upsertJob(currentJob);
    callbacks.onJobUpdate(currentJob);
    if (detail) callbacks.onStatusDetail?.(detail);
  };

  const recordStage = (stage: ProcessingStage, startedAt: number, finished: boolean) => {
    const existing = currentJob.stageMetrics.filter((m) => m.stage !== stage);
    const now = Date.now();
    return [
      ...existing,
      {
        stage,
        startedAt,
        ...(finished ? { completedAt: now, durationMs: now - startedAt } : {}),
      },
    ];
  };

  try {
    // 1. Inspect media metadata
    const inspectStart = Date.now();
    await emitUpdate(
      { stage: 'INSPECTING', stageMetrics: recordStage('INSPECTING', inspectStart, false) },
      `Inspecting ${file.name}...`,
    );
    const metadata = await inspectMediaFile(file);
    await emitUpdate({
      mediaMetadata: metadata,
      progress: 8,
      stageMetrics: recordStage('INSPECTING', inspectStart, true),
    });

    if (ctrl.cancelled) throw new Error('CANCELLED_BY_USER');

    // 2. Select compatible ASR + translation route
    const installedIds = new Set(
      installedModels.filter((m) => m.state === 'INSTALLED').map((m) => m.modelId),
    );
    const route = selectTranslationRoute({
      sourceLanguage: currentJob.config.sourceLanguage,
      targetLanguage: currentJob.config.targetLanguage,
      profile: currentJob.config.profile,
      runtime: 'web',
      installedModelIds: installedIds,
      hardware,
      preferredAsrModelId: currentJob.config.asrModelId,
      preferredTranslationModelId: currentJob.config.translationModelId,
      allowNonCommercialModels: currentJob.config.allowNonCommercialModels,
      strictOfflineMode: currentJob.config.strictOfflineMode,
    });

    if (route.blockedReason || !route.asrModel) {
      throw new Error(route.blockedReason || 'No compatible translation route found.');
    }

    await emitUpdate({
      activeAsrModelId: route.asrModel.id,
      activeTranslationModelId: route.translationModel?.id,
    });

    // 3. Extract 16kHz mono PCM audio
    const extractStart = Date.now();
    await emitUpdate(
      { stage: 'EXTRACTING_AUDIO', progress: 12, stageMetrics: recordStage('EXTRACTING_AUDIO', extractStart, false) },
      'Extracting 16 kHz mono audio stream...',
    );
    const extracted = await extractAudio16kMono(
      file,
      (detail) => callbacks.onStatusDetail?.(detail),
      currentJob.config.strictOfflineMode,
    );
    if (ctrl.cancelled) throw new Error('CANCELLED_BY_USER');

    await emitUpdate({
      progress: 22,
      mediaMetadata: { ...metadata, durationSec: metadata.durationSec || extracted.durationSec },
      stageMetrics: recordStage('EXTRACTING_AUDIO', extractStart, true),
    });

    // 4. Chunk & Voice Activity Detection
    const vadStart = Date.now();
    await emitUpdate(
      { stage: 'RUNNING_VAD', progress: 25, stageMetrics: recordStage('RUNNING_VAD', vadStart, false) },
      'Detecting speech regions and slicing bounded chunks...',
    );
    const chunks = chunkAndAnalyzeAudioVad(
      extracted.pcm,
      16000,
      currentJob.config.chunkDurationSec,
      currentJob.config.chunkOverlapSec,
      currentJob.config.enableVad,
    );
    const speechChunks = chunks.filter((c) => c.hasSpeech);
    await emitUpdate({
      totalChunks: speechChunks.length,
      processedChunks: 0,
      progress: 30,
      stageMetrics: recordStage('RUNNING_VAD', vadStart, true),
    });

    if (speechChunks.length === 0) {
      await emitUpdate({
        status: 'COMPLETED',
        stage: 'COMPLETED',
        progress: 100,
        completedAt: Date.now(),
      }, 'No spoken audio segments detected in media.');
      return currentJob;
    }

    // 5. Streaming Incremental ASR + Translation loop
    const preferWebGpu = Boolean(hardware?.webgpuAvailable);
    const asrStart = Date.now();
    let activeAccel = 'WASM';
    let accumulatedCues: SubtitleCue[] = [...currentJob.cues];
    const resumeFrom = Math.min(currentJob.processedChunks, speechChunks.length);
    const seenStarts = new Set(accumulatedCues.map((c) => Math.round(c.startMs / 400)));

    for (let i = resumeFrom; i < speechChunks.length; i++) {
      if (ctrl.cancelled) throw new Error('CANCELLED_BY_USER');
      if (ctrl.paused) {
        await emitUpdate({ status: 'PAUSED', stage: 'PAUSED' }, `Paused at chunk ${i}/${speechChunks.length}.`);
        return currentJob;
      }

      const chunk = speechChunks[i]!;
      const basePct = 30 + Math.round((i / speechChunks.length) * 65);
      await emitUpdate(
        {
          stage: 'TRANSCRIBING',
          progress: basePct,
          stageMetrics: recordStage('TRANSCRIBING', asrStart, false),
        },
        `Transcribing chunk ${i + 1}/${speechChunks.length} (${Math.round(chunk.startSec)}s–${Math.round(chunk.endSec)}s) via ${route.asrModel.name}...`,
      );

      const asrResult = await aiClient.transcribeChunk({
        repoId: route.asrModel.repoId,
        pcm: chunk.samples,
        chunkStartSec: chunk.startSec,
        sourceLang: currentJob.config.sourceLanguage,
        task: route.useWhisperDirectTranslate ? 'translate' : 'transcribe',
        preferWebGpu,
        strictOfflineMode: currentJob.config.strictOfflineMode,
        onProgress: (info) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            callbacks.onStatusDetail?.(
              `Loading ${route.asrModel!.name}: ${Math.round(info.progress)}% (${String(info.file ?? '')})`,
            );
          }
        },
      });
      activeAccel = asrResult.device === 'webgpu' ? 'WebGPU' : 'WASM';
      callbacks.onModelAutoCached?.(route.asrModel, activeAccel);

      // Break oversized ASR chunks into subtitle-friendly segments
      const refinedSegments = asrResult.segments.flatMap((seg) =>
        segmentTranscriptToTimedSubtitles(seg.text, seg.startMs, seg.endMs, 84),
      );

      const dedupedSegments = refinedSegments.filter((seg) => {
        const bucket = Math.round(seg.startMs / 400);
        if (seenStarts.has(bucket)) return false;
        seenStarts.add(bucket);
        return true;
      });

      if (dedupedSegments.length > 0) {
        const sampleTranscript = dedupedSegments.map((s) => s.text).join(' ');
        const resolvedSourceLang =
          currentJob.config.sourceLanguage === 'auto'
            ? currentJob.detectedSourceLanguage ??
              inferProbableSourceLangFromText(sampleTranscript, currentJob.config.targetLanguage)
            : currentJob.config.sourceLanguage;

        let translatedTexts: string[] = dedupedSegments.map((s) => s.text);
        let matchedTermsList: string[][] = dedupedSegments.map(() => []);

        if (route.requiresTranslation && !route.useWhisperDirectTranslate && route.translationModel) {
          await emitUpdate(
            { stage: 'TRANSLATING' },
            `Translating ${dedupedSegments.length} subtitle cues via ${route.translationModel.name}...`,
          );
          try {
            const trRes = await translateTextsWithCacheAndGlossary({
              texts: dedupedSegments.map((s) => s.text),
              sourceLang: resolvedSourceLang,
              targetLang: currentJob.config.targetLanguage,
              translationModel: route.translationModel,
              glossary,
              enableGlossary: currentJob.config.enableGlossary,
              enablePunctuationRefinement: currentJob.config.enablePunctuationRefinement,
              preferWebGpu,
              strictOfflineMode: currentJob.config.strictOfflineMode,
            });
            translatedTexts = trRes.outputs;
            matchedTermsList = trRes.matchedTermsList;
            callbacks.onModelAutoCached?.(route.translationModel, trRes.device === 'webgpu' ? 'WebGPU' : 'WASM');
          } catch (primaryErr) {
            if (route.fallbackTranslationModel && route.fallbackTranslationModel.task === 'translation') {
              const fbRes = await translateTextsWithCacheAndGlossary({
                texts: dedupedSegments.map((s) => s.text),
                sourceLang: resolvedSourceLang,
                targetLang: currentJob.config.targetLanguage,
                translationModel: route.fallbackTranslationModel,
                glossary,
                enableGlossary: currentJob.config.enableGlossary,
                enablePunctuationRefinement: currentJob.config.enablePunctuationRefinement,
                preferWebGpu,
                strictOfflineMode: currentJob.config.strictOfflineMode,
              });
              translatedTexts = fbRes.outputs;
              matchedTermsList = fbRes.matchedTermsList;
            } else {
              throw primaryErr;
            }
          }
        } else if (route.useWhisperDirectTranslate) {
          // Whisper already output English text; preserve source/translated clearly
          translatedTexts = dedupedSegments.map((s) => wrapSubtitleLines(s.text, 42));
        } else {
          translatedTexts = dedupedSegments.map((s) => wrapSubtitleLines(s.text, 42));
        }

        const newCues: SubtitleCue[] = dedupedSegments.map((seg, idx) => ({
          id: `cue-${currentJob.id}-${accumulatedCues.length + idx + 1}`,
          index: accumulatedCues.length + idx + 1,
          startMs: seg.startMs,
          endMs: seg.endMs,
          sourceText: route.useWhisperDirectTranslate ? '' : seg.text,
          translatedText: translatedTexts[idx] ?? seg.text,
          sourceLang: resolvedSourceLang,
          targetLang: currentJob.config.targetLanguage,
          confidence: null,
          heuristicScore: { kind: 'vad-energy', value: chunk.vadEnergyRms },
          glossaryMatches: matchedTermsList[idx],
        }));

        accumulatedCues = normalizeCueIndices([...accumulatedCues, ...newCues]);
      }

      await emitUpdate({
        cues: accumulatedCues,
        processedChunks: i + 1,
        activeAccelerator: activeAccel,
        progress: 30 + Math.round(((i + 1) / speechChunks.length) * 66),
      });
    }

    // 6. Optional additional target language subtitle tracks
    const extraTracks: SubtitleTrack[] = [];
    for (const extraTarget of currentJob.config.additionalTargetLanguages ?? []) {
      if (extraTarget === currentJob.config.targetLanguage || accumulatedCues.length === 0) continue;
      const srcCode =
        currentJob.config.sourceLanguage === 'auto'
          ? currentJob.detectedSourceLanguage ?? 'en'
          : currentJob.config.sourceLanguage;
      const extraRoute = selectTranslationRoute({
        sourceLanguage: srcCode,
        targetLanguage: extraTarget,
        profile: currentJob.config.profile,
        runtime: 'web',
        installedModelIds: installedIds,
        hardware,
        allowNonCommercialModels: currentJob.config.allowNonCommercialModels,
        strictOfflineMode: currentJob.config.strictOfflineMode,
      });

      if (extraRoute.translationModel) {
        const res = await translateTextsWithCacheAndGlossary({
          texts: accumulatedCues.map((c) => c.sourceText || c.translatedText),
          sourceLang: srcCode,
          targetLang: extraTarget,
          translationModel: extraRoute.translationModel,
          glossary,
          enableGlossary: currentJob.config.enableGlossary,
          enablePunctuationRefinement: currentJob.config.enablePunctuationRefinement,
          preferWebGpu,
          strictOfflineMode: currentJob.config.strictOfflineMode,
        });
        const langMeta = getLanguageByCode(extraTarget);
        extraTracks.push({
          id: `track-${extraTarget}-${Date.now()}`,
          languageCode: extraTarget,
          languageName: langMeta?.name ?? extraTarget,
          label: `${langMeta?.name ?? extraTarget} (${extraRoute.translationModel.name})`,
          isSource: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          modelId: extraRoute.translationModel.id,
          cues: accumulatedCues.map((c, idx) => ({
            ...c,
            id: `${c.id}-${extraTarget}`,
            targetLang: extraTarget,
            translatedText: res.outputs[idx] ?? '',
            glossaryMatches: res.matchedTermsList[idx],
          })),
        });
      }
    }

    await emitUpdate(
      {
        status: 'COMPLETED',
        stage: 'COMPLETED',
        progress: 100,
        additionalTracks: extraTracks,
        completedAt: Date.now(),
        stageMetrics: recordStage('TRANSCRIBING', asrStart, true),
      },
      `Completed ${accumulatedCues.length} synchronized subtitle cues (${activeAccel}).`,
    );

    return currentJob;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'CANCELLED_BY_USER') {
      await emitUpdate({
        status: 'CANCELLED',
        stage: 'CANCELLED',
        error: {
          category: 'CANCELLED',
          message: 'Processing cancelled by user.',
          recoverable: true,
        },
      });
      return currentJob;
    }

    await emitUpdate({
      status: 'FAILED',
      stage: 'FAILED',
      error: classifyError(err),
    });
    return currentJob;
  } finally {
    activeCancellations.delete(params.job.id);
  }
}
