import type {
  GlossaryEntry,
  HardwareCapabilities,
  InstalledModelRecord,
  SubtitleCue,
} from '@linguaflow/contracts';
import {
  applyGlossaryToTranslatedText,
  refineTranslationPunctuation,
} from '@linguaflow/glossary-core';
import { getLanguageByCode } from '@linguaflow/language-registry';
import { selectTranslationRoute } from '@linguaflow/translation-routing';
import { aiClient } from '@/services/aiClient';

export interface LiveAudioSessionCallbacks {
  onCue: (cue: SubtitleCue) => void;
  onStatus: (status: string) => void;
  onLevel: (rms: number) => void;
  onError: (err: string) => void;
}

export class LiveAudioTranslator {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private buffer: number[] = [];
  private isPaused = false;
  private isProcessingWindow = false;
  private sessionStartMs = 0;
  private cueCount = 0;

  async start(params: {
    sourceMode: 'mic' | 'system';
    deviceId?: string;
    sourceLanguage: string;
    targetLanguage: string;
    installedModels: readonly InstalledModelRecord[];
    glossary: readonly GlossaryEntry[];
    hardware?: HardwareCapabilities;
    allowNonCommercialModels: boolean;
    strictOfflineMode: boolean;
    callbacks: LiveAudioSessionCallbacks;
  }): Promise<void> {
    const { callbacks } = params;
    this.stop();

    if (params.sourceMode === 'system') {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('Browser does not support system/tab audio capture via getDisplayMedia.');
      }
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      if (this.stream.getAudioTracks().length === 0) {
        this.stop();
        throw new Error(
          'No audio track shared. Enable "Share tab/system audio" in the browser prompt, or use Microphone / File Studio.',
        );
      }
    } else {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser microphone capture API (getUserMedia) is unavailable.');
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: params.deviceId ? { exact: params.deviceId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    }

    const installedIds = new Set(
      params.installedModels.filter((m) => m.state === 'INSTALLED').map((m) => m.modelId),
    );
    const route = selectTranslationRoute({
      sourceLanguage: params.sourceLanguage,
      targetLanguage: params.targetLanguage,
      profile: 'FAST',
      runtime: 'web',
      installedModelIds: installedIds,
      hardware: params.hardware,
      allowNonCommercialModels: params.allowNonCommercialModels,
      strictOfflineMode: params.strictOfflineMode,
    });

    if (route.blockedReason || !route.asrModel) {
      this.stop();
      throw new Error(route.blockedReason || 'No ASR model available for live translation.');
    }

    this.sessionStartMs = Date.now();
    this.cueCount = 0;
    this.buffer = [];
    this.isPaused = false;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx({ sampleRate: 16000 });
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);

    const sampleRate = this.audioCtx.sampleRate;
    const windowSamples = sampleRate * 4; // 4-second sliding window for snappy live captions

    callbacks.onStatus(`Live audio active (${route.asrModel.name})...`);

    this.processor.onaudioprocess = (event) => {
      if (this.isPaused) return;
      const input = event.inputBuffer.getChannelData(0);
      let sq = 0;
      for (let i = 0; i < input.length; i++) {
        const sample = input[i] ?? 0;
        sq += sample * sample;
        this.buffer.push(sample);
      }
      const rms = Math.sqrt(sq / Math.max(1, input.length));
      callbacks.onLevel(rms);

      if (this.buffer.length >= windowSamples && !this.isProcessingWindow) {
        const rawSlice = new Float32Array(this.buffer.splice(0, windowSamples));
        // Resample if browser ignored 16kHz AudioContext hint
        const pcm16k =
          sampleRate === 16000
            ? rawSlice
            : downsampleLinear(rawSlice, sampleRate, 16000);

        // Energy gate to skip pure silence
        let sliceSq = 0;
        for (let i = 0; i < pcm16k.length; i++) sliceSq += (pcm16k[i] ?? 0) ** 2;
        const sliceRms = Math.sqrt(sliceSq / Math.max(1, pcm16k.length));
        if (sliceRms < 0.008) return;

        void this.processLiveWindow(pcm16k, route, params);
      }
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);
  }

  private async processLiveWindow(
    pcm16k: Float32Array,
    route: ReturnType<typeof selectTranslationRoute>,
    params: {
      sourceLanguage: string;
      targetLanguage: string;
      glossary: readonly GlossaryEntry[];
      hardware?: HardwareCapabilities;
      strictOfflineMode: boolean;
      callbacks: LiveAudioSessionCallbacks;
    },
  ): Promise<void> {
    if (!route.asrModel) return;
    this.isProcessingWindow = true;
    const endElapsedMs = Date.now() - this.sessionStartMs;
    const startElapsedMs = Math.max(0, endElapsedMs - 4000);

    try {
      const asr = await aiClient.transcribeChunk({
        repoId: route.asrModel.repoId,
        pcm: pcm16k,
        chunkStartSec: startElapsedMs / 1000,
        sourceLang: params.sourceLanguage,
        task: route.useWhisperDirectTranslate ? 'translate' : 'transcribe',
        preferWebGpu: Boolean(params.hardware?.webgpuAvailable),
        strictOfflineMode: params.strictOfflineMode,
      });

      const spoken = asr.text.trim();
      if (!spoken || /^\[.*\]$/.test(spoken)) return;

      let translated = spoken;
      if (route.requiresTranslation && !route.useWhisperDirectTranslate && route.translationModel) {
        const srcCode = params.sourceLanguage === 'auto' ? 'en' : params.sourceLanguage;
        const srcInfo = getLanguageByCode(srcCode);
        const tgtInfo = getLanguageByCode(params.targetLanguage);
        const tr = await aiClient.translateBatch({
          repoId: route.translationModel.repoId,
          texts: [spoken],
          srcLangCode: route.translationModel.id.startsWith('m2m100')
            ? srcInfo?.m2mCode
            : route.translationModel.id.startsWith('nllb')
              ? srcInfo?.nllbCode
              : undefined,
          tgtLangCode: route.translationModel.id.startsWith('m2m100')
            ? tgtInfo?.m2mCode
            : route.translationModel.id.startsWith('nllb')
              ? tgtInfo?.nllbCode
              : undefined,
          preferWebGpu: Boolean(params.hardware?.webgpuAvailable),
          strictOfflineMode: params.strictOfflineMode,
        });
        translated = refineTranslationPunctuation(
          tr.translations[0] ?? spoken,
          spoken,
          params.targetLanguage,
        );
      }

      const gloss = applyGlossaryToTranslatedText(
        translated,
        params.glossary,
        params.sourceLanguage,
        params.targetLanguage,
      );

      this.cueCount += 1;
      params.callbacks.onCue({
        id: `live-${this.sessionStartMs}-${this.cueCount}`,
        index: this.cueCount,
        startMs: startElapsedMs,
        endMs: endElapsedMs,
        sourceText: route.useWhisperDirectTranslate ? '' : spoken,
        translatedText: gloss.text,
        sourceLang: params.sourceLanguage,
        targetLang: params.targetLanguage,
        confidence: null,
        glossaryMatches: gloss.matchedTerms,
      });
    } catch (err) {
      params.callbacks.onError(err instanceof Error ? err.message : String(err));
    } finally {
      this.isProcessingWindow = false;
    }
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  stop(): void {
    this.processor?.disconnect();
    this.sourceNode?.disconnect();
    this.audioCtx?.close().catch(() => undefined);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.processor = null;
    this.sourceNode = null;
    this.audioCtx = null;
    this.stream = null;
    this.buffer = [];
    this.isProcessingWindow = false;
  }
}

function downsampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const output = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(input.length - 1, idx + 1)] ?? a;
    output[i] = a + (b - a) * frac;
  }
  return output;
}
