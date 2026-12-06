import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileAudio,
  FileText,
  Film,
  Pause,
  Play,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { MediaMetadata, SubtitleFormat } from '@linguaflow/contracts';
import {
  evaluateLanguagePairCompatibility,
  getAllLanguages,
  getLanguageByCode,
} from '@linguaflow/language-registry';
import { MODEL_CATALOG } from '@linguaflow/model-registry';
import { serializeSubtitles } from '@linguaflow/subtitle-core';
import { selectTranslationRoute } from '@linguaflow/translation-routing';
import { MediaPlayer } from '@/components/ui/MediaPlayer';
import {
  Badge,
  Button,
  Card,
  LanguageSelect,
  PageHeader,
  ProgressTrack,
} from '@/components/ui/Primitives';
import {
  formatBytes,
  formatDurationSec,
  formatMsTimecode,
  triggerTextDownload,
} from '@/components/ui/formatters';
import {
  buildChapterSummaries,
  extractVocabularyFlashcards,
  speakTextLocally,
} from '@/services/advancedFeatures';
import { inspectMediaFile } from '@/services/mediaProbe';
import { useAppStore } from '@/store/useAppStore';

export const StudioPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    preferences,
    hardware,
    jobs,
    activeJobId,
    activeMediaFile,
    activeMediaUrl,
    statusDetail,
    installedModels,
    setActiveMediaFile,
    startNewTranslationJob,
    pauseJob,
    cancelJob,
    downloadModel,
    updateSubtitleAppearance,
    pushToast,
  } = useAppStore();

  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [probedMeta, setProbedMeta] = useState<MediaMetadata | null>(null);
  const [sourceLang, setSourceLang] = useState(preferences.defaultSourceLanguage);
  const [targetLang, setTargetLang] = useState(preferences.defaultTargetLanguage);
  const [extraTargetLang, setExtraTargetLang] = useState('');
  const [asrOverride, setAsrOverride] = useState(preferences.preferredAsrModelId);
  const [translationOverride, setTranslationOverride] = useState(
    preferences.preferredTranslationModelId,
  );
  const [dragOver, setDragOver] = useState(false);
  const [seekToMs, setSeekToMs] = useState<number | null>(null);
  const [currentPlayMs, setCurrentPlayMs] = useState(0);
  const [rightTab, setRightTab] = useState<'subtitles' | 'study'>('subtitles');

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) ?? null,
    [jobs, activeJobId],
  );

  const installedIds = useMemo(
    () =>
      new Set(
        installedModels.filter((m) => m.state === 'INSTALLED').map((m) => m.modelId),
      ),
    [installedModels],
  );

  const routePlan = useMemo(
    () =>
      selectTranslationRoute({
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        profile: preferences.qualityProfile,
        runtime: 'web',
        installedModelIds: installedIds,
        hardware: hardware ?? undefined,
        preferredAsrModelId: asrOverride || undefined,
        preferredTranslationModelId: translationOverride || undefined,
        allowNonCommercialModels: preferences.allowNonCommercialModels,
        strictOfflineMode: preferences.strictOfflineMode,
      }),
    [
      sourceLang,
      targetLang,
      preferences.qualityProfile,
      preferences.allowNonCommercialModels,
      preferences.strictOfflineMode,
      installedIds,
      hardware,
      asrOverride,
      translationOverride,
    ],
  );

  const pairCompat = useMemo(() => {
    if (sourceLang === 'auto') return null;
    return evaluateLanguagePairCompatibility(
      sourceLang,
      targetLang,
      MODEL_CATALOG.filter((m) => m.runtimes.includes('web_onnx') || m.runtimes.includes('web_wasm')),
      installedIds,
      { allowNonCommercial: preferences.allowNonCommercialModels },
    );
  }, [sourceLang, targetLang, installedIds, preferences.allowNonCommercialModels]);

  const webAsrModels = useMemo(
    () =>
      MODEL_CATALOG.filter(
        (m) => m.task === 'asr' && (m.runtimes.includes('web_onnx') || m.runtimes.includes('web_wasm')),
      ),
    [],
  );

  const webTranslationModels = useMemo(
    () =>
      MODEL_CATALOG.filter(
        (m) =>
          m.task === 'translation' &&
          (m.runtimes.includes('web_onnx') || m.runtimes.includes('web_wasm')) &&
          (m.commercialAllowed || preferences.allowNonCommercialModels),
      ),
    [preferences.allowNonCommercialModels],
  );

  const flashcards = useMemo(
    () => extractVocabularyFlashcards(activeJob?.cues ?? []),
    [activeJob?.cues],
  );
  const chapters = useMemo(
    () => buildChapterSummaries(activeJob?.cues ?? []),
    [activeJob?.cues],
  );

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const primary = files[0]!;
    try {
      const meta = await inspectMediaFile(primary);
      setProbedMeta(meta);
      setActiveMediaFile(primary);
      setQueuedFiles(files);
      pushToast({
        kind: 'info',
        title: `Loaded ${primary.name}`,
        detail: `${meta.containerFormat} · ${formatBytes(meta.sizeBytes)}${meta.durationSec ? ` · ${formatDurationSec(meta.durationSec)}` : ''}`,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Unsupported Media Format',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleStartProcessing = async () => {
    const filesToProcess = queuedFiles.length > 0 ? queuedFiles : activeMediaFile ? [activeMediaFile] : [];
    if (filesToProcess.length === 0) {
      pushToast({
        kind: 'warning',
        title: 'No Media Selected',
        detail: 'Select or drop a video/audio file first.',
      });
      return;
    }

    for (const file of filesToProcess) {
      await startNewTranslationJob({
        file,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        additionalTargetLanguages: extraTargetLang ? [extraTargetLang] : undefined,
        asrModelId: asrOverride || undefined,
        translationModelId: translationOverride || undefined,
      });
    }
  };

  const handleExport = (format: SubtitleFormat, mode: 'translated' | 'source' | 'dual') => {
    if (!activeJob || activeJob.cues.length === 0) return;
    const text = serializeSubtitles(activeJob.cues, format, {
      mode,
      includeSpeakerLabels: preferences.subtitleAppearance.showSpeakerLabels,
      title: activeJob.title,
    });
    const suffix = mode === 'dual' ? 'dual' : mode === 'source' ? 'source' : targetLang;
    triggerTextDownload(text, `${activeJob.title}.${suffix}.${format}`);
  };

  const isRunning = activeJob?.status === 'RUNNING';
  const effectiveMeta = probedMeta ?? activeJob?.mediaMetadata ?? null;

  return (
    <div>
      <PageHeader
        title="Translation Studio"
        subtitle="Import local video or audio, inspect streams, transcribe incrementally, and preview synchronized subtitles."
        actions={
          activeJob && activeJob.cues.length > 0 ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => handleExport('srt', 'translated')}>
                <Download className="h-3.5 w-3.5" />
                Export SRT
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleExport('vtt', 'dual')}>
                Dual VTT
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleExport('ass', 'dual')}>
                Dual ASS
              </Button>
              <Button size="sm" variant="primary" onClick={() => navigate('/subtitles')}>
                Open Editor
              </Button>
            </>
          ) : null
        }
      />

      {/* Top Import + Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        {/* Dropzone & Media Metadata */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files.length > 0) {
                  void handleFilesSelected(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                dragOver
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-strong)] hover:border-[var(--accent)]/60 bg-[var(--bg-panel)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="video/*,audio/*,.mkv,.mp4,.mov,.webm,.mp3,.wav,.m4a,.aac,.flac,.ogg"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFilesSelected(e.target.files);
                }}
              />
              <Upload className="h-6 w-6 text-[var(--accent)] mb-2" />
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Drop movies, clips, or audio files here
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                MP4, MKV, MOV, WEBM, MP3, WAV, M4A, AAC, FLAC, OGG
              </div>
            </div>

            {/* Queued files list */}
            {queuedFiles.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {queuedFiles.map((f, idx) => (
                  <Badge key={`${f.name}-${idx}`} variant={idx === 0 ? 'accent' : 'neutral'}>
                    {f.name}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQueuedFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="ml-1 hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            {/* Metadata Display */}
            {effectiveMeta && (
              <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text-primary)] truncate flex items-center gap-1.5">
                    {effectiveMeta.hasVideo ? (
                      <Film className="h-3.5 w-3.5 text-[var(--accent)]" />
                    ) : (
                      <FileAudio className="h-3.5 w-3.5 text-[var(--accent)]" />
                    )}
                    {effectiveMeta.fileName}
                  </span>
                  <Badge>{effectiveMeta.containerFormat}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-[var(--text-secondary)] font-mono-code">
                  <div>Size: {formatBytes(effectiveMeta.sizeBytes)}</div>
                  <div>
                    Duration: {effectiveMeta.durationSec ? formatDurationSec(effectiveMeta.durationSec) : 'Probing'}
                  </div>
                  <div>
                    {effectiveMeta.width && effectiveMeta.height
                      ? `${effectiveMeta.width}×${effectiveMeta.height}`
                      : 'Audio Track'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Language & Model Controls */}
        <Card className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LanguageSelect
              id="studio-src-lang"
              label="Source Speech Language"
              value={sourceLang}
              onChange={setSourceLang}
              includeAuto
            />
            <LanguageSelect
              id="studio-tgt-lang"
              label="Target Subtitle Language"
              value={targetLang}
              onChange={setTargetLang}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="studio-asr-model"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                ASR Engine (Whisper)
              </label>
              <select
                id="studio-asr-model"
                value={asrOverride}
                onChange={(e) => setAsrOverride(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">Auto ({preferences.qualityProfile})</option>
                {webAsrModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {installedIds.has(m.id) ? '✓' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="studio-trans-model"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Translation Model
              </label>
              <select
                id="studio-trans-model"
                value={translationOverride}
                onChange={(e) => setTranslationOverride(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">Auto Router ({routePlan.translationModel?.name ?? 'Direct'})</option>
                {webTranslationModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {installedIds.has(m.id) ? '✓' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="studio-extra-lang"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Extra Track (Optional)
              </label>
              <select
                id="studio-extra-lang"
                value={extraTargetLang}
                onChange={(e) => setExtraTargetLang(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">None (Single target)</option>
                {getAllLanguages()
                  .filter((l) => l.code !== targetLang)
                  .map((l) => (
                    <option key={l.code} value={l.code}>
                      + {l.name} ({l.code})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Real Compatibility Status & Route Explanation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {routePlan.blockedReason ? (
                <AlertTriangle className="h-4 w-4 text-[var(--danger)] shrink-0 mt-0.5" />
              ) : routePlan.isOfflineReady ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0 mt-0.5" />
              ) : (
                <Download className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" />
              )}
              <div className="text-xs min-w-0">
                <div className="font-medium text-[var(--text-primary)]">
                  {routePlan.blockedReason
                    ? 'Route Blocked'
                    : routePlan.isOfflineReady
                      ? 'Ready for 100% Offline Inference'
                      : 'Models Will Download & Cache Locally on First Run'}
                  {pairCompat ? ` · ${pairCompat.tier}` : ''}
                </div>
                <div className="text-[var(--text-secondary)] mt-0.5 break-words">
                  {routePlan.blockedReason ?? routePlan.explanation}
                </div>
              </div>
            </div>

            {routePlan.missingModels.length > 0 && !preferences.strictOfflineMode && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => routePlan.missingModels.forEach((m) => downloadModel(m.id))}
                className="shrink-0"
              >
                Pre-download ({routePlan.missingModels.length})
              </Button>
            )}
          </div>

          {/* Pipeline Action Controls & Progress */}
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  disabled={isRunning || Boolean(routePlan.blockedReason) || !activeMediaFile}
                  onClick={() => void handleStartProcessing()}
                >
                  <Play className="h-4 w-4" />
                  {isRunning ? 'Processing…' : 'Transcribe & Translate'}
                </Button>
                {isRunning && activeJob && (
                  <>
                    <Button variant="secondary" onClick={() => pauseJob(activeJob.id)}>
                      <Pause className="h-4 w-4" />
                      Pause
                    </Button>
                    <Button variant="danger" onClick={() => cancelJob(activeJob.id)}>
                      <Square className="h-4 w-4" />
                      Cancel
                    </Button>
                  </>
                )}
              </div>

              {activeJob && (
                <div className="flex items-center gap-2 text-xs font-mono-code text-[var(--text-secondary)]">
                  <Badge variant={activeJob.status === 'COMPLETED' ? 'success' : 'accent'}>
                    {activeJob.stage}
                  </Badge>
                  <span>{activeJob.progress}%</span>
                  {activeJob.totalChunks > 0 && (
                    <span>
                      ({activeJob.processedChunks}/{activeJob.totalChunks} chunks)
                    </span>
                  )}
                </div>
              )}
            </div>

            {(isRunning || (activeJob && activeJob.progress > 0 && activeJob.progress < 100)) && (
              <div className="space-y-1">
                <ProgressTrack value={activeJob?.progress ?? 0} />
                {statusDetail && (
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    {statusDetail}
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Main Split Workspace: Player + Synchronized Transcript/Translation Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7">
          <MediaPlayer
            mediaUrl={activeMediaUrl}
            hasVideo={effectiveMeta?.hasVideo ?? true}
            title={activeJob?.title ?? effectiveMeta?.fileName ?? 'LINGUAFLOW Player'}
            cues={activeJob?.cues ?? []}
            additionalTracks={activeJob?.additionalTracks ?? []}
            appearance={preferences.subtitleAppearance}
            targetLanguage={targetLang}
            seekToMs={seekToMs}
            onTimeUpdateMs={setCurrentPlayMs}
            onUpdateAppearance={(patch) => void updateSubtitleAppearance(patch)}
          />
        </div>

        <Card className="xl:col-span-5 flex flex-col h-[480px] p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRightTab('subtitles')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  rightTab === 'subtitles'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FileText className="inline h-3.5 w-3.5 mr-1" />
                Live Subtitles ({activeJob?.cues.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('study')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  rightTab === 'study'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="inline h-3.5 w-3.5 mr-1" />
                Chapters & Study
              </button>
            </div>

            {activeJob?.activeAccelerator && (
              <Badge variant="neutral">{activeJob.activeAccelerator}</Badge>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {rightTab === 'subtitles' ? (
              !activeJob || activeJob.cues.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-[var(--text-muted)]">
                  Subtitles stream here incrementally as chunks are transcribed and translated.
                </div>
              ) : (
                activeJob.cues.map((cue) => {
                  const isActive =
                    currentPlayMs >= cue.startMs && currentPlayMs <= cue.endMs;
                  return (
                    <div
                      key={cue.id}
                      onClick={() => setSeekToMs(cue.startMs)}
                      className={`group rounded-lg border p-2.5 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono-code mb-1">
                        <span>
                          #{cue.index} · {formatMsTimecode(cue.startMs)} → {formatMsTimecode(cue.endMs)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakTextLocally(
                              cue.translatedText || cue.sourceText,
                              cue.targetLang || targetLang,
                            );
                          }}
                          title="Speak cue locally"
                          className="opacity-70 hover:opacity-100 text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div
                        dir="auto"
                        className="text-sm font-medium text-[var(--text-primary)] whitespace-pre-line"
                      >
                        {cue.translatedText}
                      </div>
                      {cue.sourceText && cue.sourceText !== cue.translatedText && (
                        <div
                          dir="auto"
                          className="mt-1 text-xs text-[var(--text-secondary)] whitespace-pre-line"
                        >
                          {cue.sourceText}
                        </div>
                      )}
                      {cue.glossaryMatches && cue.glossaryMatches.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {cue.glossaryMatches.map((term) => (
                            <Badge key={term} variant="accent">
                              {term}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)] mb-2">
                    Timeline Chapters ({chapters.length})
                  </h3>
                  {chapters.length === 0 ? (
                    <p className="text-[var(--text-muted)]">Generate subtitles to view chapter summaries.</p>
                  ) : (
                    <div className="space-y-2">
                      {chapters.map((ch) => (
                        <button
                          key={ch.chapterIndex}
                          type="button"
                          onClick={() => setSeekToMs(ch.startMs)}
                          className="w-full text-left rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 hover:border-[var(--accent)] cursor-pointer"
                        >
                          <div className="flex justify-between font-mono-code text-[11px] text-[var(--accent)]">
                            <span>Chapter {ch.chapterIndex}</span>
                            <span>
                              {formatMsTimecode(ch.startMs)} · {ch.cueCount} cues
                            </span>
                          </div>
                          <div className="mt-1 text-[var(--text-secondary)] line-clamp-2">
                            {ch.keySnippet}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-[var(--text-primary)] mb-2">
                    Vocabulary Flashcards ({flashcards.length})
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {flashcards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {card.sourceTerm}
                          </span>
                          <Badge>{card.frequency}×</Badge>
                        </div>
                        <div className="mt-1 text-[var(--text-secondary)]">
                          {card.translatedContext}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)] italic">
                          {getLanguageByCode(sourceLang)?.name ?? sourceLang}: {card.sourceSentence}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
