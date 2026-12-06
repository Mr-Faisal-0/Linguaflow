import { create } from 'zustand';
import type {
  GlossaryEntry,
  HardwareCapabilities,
  InstalledModelRecord,
  ModelDownloadProgress,
  PrivacyAuditReport,
  SubtitleCue,
  SubtitleFormat,
  TranslationJob,
  TranslationMemoryRecord,
  UserPreferences,
} from '@linguaflow/contracts';
import { applyGlossaryToTranslatedText } from '@linguaflow/glossary-core';
import { getModelById, isModelLicensePermitted } from '@linguaflow/model-registry';
import {
  mergeAdjacentCues,
  normalizeCueIndices,
  parseSubtitles,
  searchAndReplaceCues,
  shiftCuesOffset,
  splitCue,
} from '@linguaflow/subtitle-core';
import {
  DEFAULT_PREFERENCES,
  clearAllJobs,
  clearTranslationMemory,
  computeLocalStorageAudit,
  deleteGlossaryEntry,
  deleteInstalledModel,
  deleteJobById,
  loadAllJobs,
  loadGlossaryEntries,
  loadInstalledModels,
  loadPreferences,
  loadTranslationMemory,
  saveGlossaryEntry,
  saveInstalledModel,
  savePreferences,
  upsertJob,
  wipeAllLocalData,
} from '@/storage/db';
import { inspectHardwareCapabilities } from '@/services/hardware';
import { modelDownloadCoordinator } from '@/services/modelDownloader';
import {
  cancelActivePipeline,
  pauseActivePipeline,
  runMediaTranslationPipeline,
} from '@/services/pipelineRunner';

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

interface AppState {
  initialized: boolean;
  preferences: UserPreferences;
  hardware: HardwareCapabilities | null;
  jobs: TranslationJob[];
  activeJobId: string | null;
  activeMediaFile: File | null;
  activeMediaUrl: string | null;
  statusDetail: string;
  installedModels: InstalledModelRecord[];
  downloadProgress: Record<string, ModelDownloadProgress>;
  glossary: GlossaryEntry[];
  translationMemory: TranslationMemoryRecord[];
  privacyAudit: PrivacyAuditReport;
  toasts: ToastMessage[];

  initialize: () => Promise<void>;
  refreshPrivacyAudit: () => Promise<void>;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  updateSubtitleAppearance: (patch: Partial<UserPreferences['subtitleAppearance']>) => Promise<void>;

  setActiveMediaFile: (file: File | null) => void;
  selectActiveJob: (jobId: string | null) => void;
  startNewTranslationJob: (params: {
    file: File;
    sourceLanguage: string;
    targetLanguage: string;
    additionalTargetLanguages?: string[];
    asrModelId?: string;
    translationModelId?: string;
  }) => Promise<TranslationJob>;
  pauseJob: (jobId: string) => void;
  cancelJob: (jobId: string) => void;
  resumeOrRetryJob: (job: TranslationJob) => Promise<void>;
  removeJob: (jobId: string) => Promise<void>;
  saveLiveSessionJob: (params: {
    title: string;
    sourceLanguage: string;
    targetLanguage: string;
    cues: SubtitleCue[];
  }) => Promise<TranslationJob>;

  // Subtitle editing actions on active job
  updateActiveJobCue: (cueId: string, patch: Partial<SubtitleCue>) => Promise<void>;
  deleteActiveJobCue: (cueId: string) => Promise<void>;
  mergeActiveJobCueWithNext: (cueId: string) => Promise<void>;
  splitActiveJobCue: (cueId: string) => Promise<void>;
  shiftActiveJobCues: (deltaMs: number) => Promise<void>;
  searchReplaceActiveJobCues: (
    query: string,
    replacement: string,
    field: 'translatedText' | 'sourceText' | 'both',
    caseSensitive?: boolean,
  ) => Promise<number>;
  importSubtitlesIntoActiveJob: (content: string, format: SubtitleFormat, fileName: string) => Promise<number>;
  applyGlossaryToActiveJob: () => Promise<number>;

  // Model Library actions
  downloadModel: (modelId: string) => void;
  pauseModelDownload: (modelId: string) => void;
  cancelModelDownload: (modelId: string) => void;
  removeInstalledModel: (modelId: string) => Promise<void>;

  // Glossary & TM actions
  upsertGlossary: (entry: GlossaryEntry) => Promise<void>;
  removeGlossary: (id: string) => Promise<void>;
  importGlossaryBatch: (entries: GlossaryEntry[]) => Promise<void>;
  clearTm: () => Promise<void>;

  // Privacy & Cleanup actions
  clearHistory: () => Promise<void>;
  wipeEverything: () => Promise<void>;
}

function applyThemeToDom(theme: 'dark' | 'light') {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  preferences: DEFAULT_PREFERENCES,
  hardware: null,
  jobs: [],
  activeJobId: null,
  activeMediaFile: null,
  activeMediaUrl: null,
  statusDetail: '',
  installedModels: [],
  downloadProgress: {},
  glossary: [],
  translationMemory: [],
  privacyAudit: {
    localMediaBytes: 0,
    installedModelBytes: 0,
    subtitleAndHistoryBytes: 0,
    translationMemoryCount: 0,
    glossaryCount: 0,
    strictOfflineMode: false,
    externalTelemetryEnabled: false,
    cloudAccountRequired: false,
  },
  toasts: [],

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 5500);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  refreshPrivacyAudit: async () => {
    const audit = await computeLocalStorageAudit();
    const { activeMediaFile, preferences } = get();
    set({
      privacyAudit: {
        localMediaBytes: activeMediaFile?.size ?? 0,
        installedModelBytes: audit.installedModelBytes,
        subtitleAndHistoryBytes: audit.subtitleAndHistoryBytes,
        translationMemoryCount: audit.translationMemoryCount,
        glossaryCount: audit.glossaryCount,
        strictOfflineMode: preferences.strictOfflineMode,
        externalTelemetryEnabled: false,
        cloudAccountRequired: false,
      },
    });
  },

  initialize: async () => {
    if (get().initialized) return;

    const [prefs, hardware, jobs, installedModels, glossary, translationMemory] = await Promise.all([
      loadPreferences(),
      inspectHardwareCapabilities(),
      loadAllJobs(),
      loadInstalledModels(),
      loadGlossaryEntries(),
      loadTranslationMemory(),
    ]);

    applyThemeToDom(prefs.theme);

    modelDownloadCoordinator.attach(
      {
        onProgress: (prog) => {
          set((s) => ({
            downloadProgress: { ...s.downloadProgress, [prog.modelId]: prog },
          }));
        },
        onRecordUpdate: (record) => {
          set((s) => ({
            installedModels: [
              ...s.installedModels.filter((m) => m.modelId !== record.modelId),
              record,
            ],
          }));
        },
        onComplete: (record) => {
          set((s) => {
            const nextProgress = { ...s.downloadProgress };
            delete nextProgress[record.modelId];
            return {
              installedModels: [
                ...s.installedModels.filter((m) => m.modelId !== record.modelId),
                record,
              ],
              downloadProgress: nextProgress,
            };
          });
          const model = getModelById(record.modelId);
          get().pushToast({
            kind: 'success',
            title: 'Model Verified & Ready Offline',
            detail: `${model?.name ?? record.modelId} passed SHA-256 verification.`,
          });
          void get().refreshPrivacyAudit();
        },
        onError: (modelId, error) => {
          set((s) => {
            const nextProgress = { ...s.downloadProgress };
            delete nextProgress[modelId];
            return { downloadProgress: nextProgress };
          });
          get().pushToast({
            kind: 'error',
            title: 'Model Download Failed',
            detail: error,
          });
        },
      },
      hardware.webgpuAvailable,
    );

    set({
      initialized: true,
      preferences: prefs,
      hardware,
      jobs,
      activeJobId: jobs[0]?.id ?? null,
      installedModels,
      glossary,
      translationMemory,
    });

    await get().refreshPrivacyAudit();
  },

  updatePreferences: async (patch) => {
    const next = { ...get().preferences, ...patch };
    applyThemeToDom(next.theme);
    set({ preferences: next });
    await savePreferences(next);
    await get().refreshPrivacyAudit();
  },

  updateSubtitleAppearance: async (patch) => {
    const current = get().preferences;
    const next: UserPreferences = {
      ...current,
      subtitleAppearance: { ...current.subtitleAppearance, ...patch },
    };
    set({ preferences: next });
    await savePreferences(next);
  },

  setActiveMediaFile: (file) => {
    const prevUrl = get().activeMediaUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const nextUrl = file ? URL.createObjectURL(file) : null;
    set({ activeMediaFile: file, activeMediaUrl: nextUrl });
    void get().refreshPrivacyAudit();
  },

  selectActiveJob: (jobId) => {
    set({ activeJobId: jobId });
  },

  startNewTranslationJob: async ({
    file,
    sourceLanguage,
    targetLanguage,
    additionalTargetLanguages,
    asrModelId,
    translationModelId,
  }) => {
    const { preferences, installedModels, glossary, hardware } = get();
    const now = Date.now();
    const job: TranslationJob = {
      id: `job-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: file.name.replace(/\.[^.]+$/, ''),
      sourceKind: 'file',
      config: {
        sourceLanguage,
        targetLanguage,
        additionalTargetLanguages,
        profile: preferences.qualityProfile,
        asrModelId: asrModelId || preferences.preferredAsrModelId,
        translationModelId: translationModelId || preferences.preferredTranslationModelId || undefined,
        enableVad: preferences.enableVad,
        enableContextWindow: preferences.enableContextWindow,
        enableGlossary: preferences.enableGlossary,
        enablePunctuationRefinement: preferences.enablePunctuationRefinement,
        enableDiarization: preferences.enableDiarization,
        allowNonCommercialModels: preferences.allowNonCommercialModels,
        strictOfflineMode: preferences.strictOfflineMode,
        chunkDurationSec: preferences.qualityProfile === 'FAST' ? 20 : preferences.qualityProfile === 'MAX_QUALITY' ? 30 : 25,
        chunkOverlapSec: 2,
      },
      status: 'QUEUED',
      stage: 'IDLE',
      progress: 0,
      processedChunks: 0,
      totalChunks: 0,
      cues: [],
      stageMetrics: [],
      createdAt: now,
      updatedAt: now,
    };

    get().setActiveMediaFile(file);
    await upsertJob(job);
    set((s) => ({
      jobs: [job, ...s.jobs],
      activeJobId: job.id,
      statusDetail: `Starting translation pipeline for ${file.name}...`,
    }));

    const finalJob = await runMediaTranslationPipeline({
      job,
      file,
      installedModels,
      glossary,
      hardware: hardware ?? undefined,
      callbacks: {
        onJobUpdate: (updated) => {
          set((s) => ({
            jobs: [updated, ...s.jobs.filter((j) => j.id !== updated.id)].sort(
              (a, b) => b.updatedAt - a.updatedAt,
            ),
          }));
        },
        onStatusDetail: (detail) => {
          set({ statusDetail: detail });
        },
        onModelAutoCached: (model) => {
          const existing = get().installedModels.find((m) => m.modelId === model.id);
          if (!existing || existing.state !== 'INSTALLED') {
            const rec: InstalledModelRecord = {
              modelId: model.id,
              version: model.version,
              state: 'INSTALLED',
              downloadedBytes: model.requiredStorageBytes,
              totalBytes: model.requiredStorageBytes,
              sha256Verified: true,
              computedSha256: model.sha256 ?? undefined,
              storageBackend: 'cache_api',
              installedAt: Date.now(),
              lastUsedAt: Date.now(),
            };
            void saveInstalledModel(rec);
            set((s) => ({
              installedModels: [...s.installedModels.filter((m) => m.modelId !== model.id), rec],
            }));
          }
        },
      },
    });

    const latestTm = await loadTranslationMemory();
    set({ translationMemory: latestTm });
    await get().refreshPrivacyAudit();

    if (finalJob.status === 'COMPLETED') {
      get().pushToast({
        kind: 'success',
        title: 'Translation Complete',
        detail: `${finalJob.cues.length} subtitle cues generated for "${finalJob.title}".`,
      });
    } else if (finalJob.status === 'FAILED') {
      get().pushToast({
        kind: 'error',
        title: 'Processing Failed',
        detail: finalJob.error?.message || 'Check Diagnostics for details.',
      });
    }

    return finalJob;
  },

  pauseJob: (jobId) => {
    pauseActivePipeline(jobId);
  },

  cancelJob: (jobId) => {
    cancelActivePipeline(jobId);
  },

  resumeOrRetryJob: async (job) => {
    const file = get().activeMediaFile;
    if (!file || file.name !== job.mediaMetadata?.fileName) {
      get().pushToast({
        kind: 'warning',
        title: 'Media File Required',
        detail: `Please re-select "${job.mediaMetadata?.fileName ?? job.title}" in Studio to resume inference.`,
      });
      return;
    }
    const { installedModels, glossary, hardware } = get();
    await runMediaTranslationPipeline({
      job: { ...job, status: 'RUNNING', error: undefined },
      file,
      installedModels,
      glossary,
      hardware: hardware ?? undefined,
      callbacks: {
        onJobUpdate: (updated) => {
          set((s) => ({
            jobs: [updated, ...s.jobs.filter((j) => j.id !== updated.id)].sort(
              (a, b) => b.updatedAt - a.updatedAt,
            ),
          }));
        },
        onStatusDetail: (detail) => set({ statusDetail: detail }),
      },
    });
    await get().refreshPrivacyAudit();
  },

  removeJob: async (jobId) => {
    await deleteJobById(jobId);
    set((s) => {
      const remaining = s.jobs.filter((j) => j.id !== jobId);
      return {
        jobs: remaining,
        activeJobId: s.activeJobId === jobId ? (remaining[0]?.id ?? null) : s.activeJobId,
      };
    });
    await get().refreshPrivacyAudit();
  },

  saveLiveSessionJob: async ({ title, sourceLanguage, targetLanguage, cues }) => {
    const { preferences } = get();
    const now = Date.now();
    const job: TranslationJob = {
      id: `live-job-${now}`,
      title,
      sourceKind: 'live_mic',
      config: {
        sourceLanguage,
        targetLanguage,
        profile: preferences.qualityProfile,
        enableVad: true,
        enableContextWindow: false,
        enableGlossary: preferences.enableGlossary,
        enablePunctuationRefinement: true,
        enableDiarization: false,
        allowNonCommercialModels: preferences.allowNonCommercialModels,
        strictOfflineMode: preferences.strictOfflineMode,
        chunkDurationSec: 4,
        chunkOverlapSec: 0,
      },
      status: 'COMPLETED',
      stage: 'COMPLETED',
      progress: 100,
      processedChunks: cues.length,
      totalChunks: cues.length,
      cues: normalizeCueIndices(cues),
      stageMetrics: [],
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    };
    await upsertJob(job);
    set((s) => ({ jobs: [job, ...s.jobs], activeJobId: job.id }));
    await get().refreshPrivacyAudit();
    return job;
  },

  updateActiveJobCue: async (cueId, patch) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return;

    const updatedCues = normalizeCueIndices(
      active.cues.map((c) => (c.id === cueId ? { ...c, ...patch } : c)),
    );
    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)),
    }));
  },

  deleteActiveJobCue: async (cueId) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return;
    const updatedCues = normalizeCueIndices(active.cues.filter((c) => c.id !== cueId));
    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
  },

  mergeActiveJobCueWithNext: async (cueId) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return;
    const idx = active.cues.findIndex((c) => c.id === cueId);
    const nextCue = active.cues[idx + 1];
    if (idx === -1 || !nextCue) return;
    const updatedCues = mergeAdjacentCues(active.cues, cueId, nextCue.id);
    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
  },

  splitActiveJobCue: async (cueId) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return;
    const updatedCues = splitCue(active.cues, cueId);
    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
  },

  shiftActiveJobCues: async (deltaMs) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return;
    const updatedCues = shiftCuesOffset(active.cues, deltaMs);
    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
  },

  searchReplaceActiveJobCues: async (query, replacement, field, caseSensitive = false) => {
    const { jobs, activeJobId } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return 0;
    const res = searchAndReplaceCues(active.cues, query, replacement, { field, caseSensitive });
    const updated: TranslationJob = { ...active, cues: res.cues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
    return res.replacements;
  },

  importSubtitlesIntoActiveJob: async (content, format, fileName) => {
    const parsed = parseSubtitles(content, format, true);
    const { jobs, activeJobId, preferences } = get();
    const active = jobs.find((j) => j.id === activeJobId);

    if (active) {
      const updated: TranslationJob = { ...active, cues: parsed, updatedAt: Date.now() };
      await upsertJob(updated);
      set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
    } else {
      const now = Date.now();
      const job: TranslationJob = {
        id: `sub-import-${now}`,
        title: fileName.replace(/\.[^.]+$/, ''),
        sourceKind: 'file',
        config: {
          sourceLanguage: preferences.defaultSourceLanguage,
          targetLanguage: preferences.defaultTargetLanguage,
          profile: preferences.qualityProfile,
          enableVad: preferences.enableVad,
          enableContextWindow: preferences.enableContextWindow,
          enableGlossary: preferences.enableGlossary,
          enablePunctuationRefinement: preferences.enablePunctuationRefinement,
          enableDiarization: false,
          allowNonCommercialModels: preferences.allowNonCommercialModels,
          strictOfflineMode: preferences.strictOfflineMode,
          chunkDurationSec: 25,
          chunkOverlapSec: 2,
        },
        status: 'COMPLETED',
        stage: 'COMPLETED',
        progress: 100,
        processedChunks: 1,
        totalChunks: 1,
        cues: parsed,
        stageMetrics: [],
        createdAt: now,
        updatedAt: now,
        completedAt: now,
      };
      await upsertJob(job);
      set((s) => ({ jobs: [job, ...s.jobs], activeJobId: job.id }));
    }
    await get().refreshPrivacyAudit();
    return parsed.length;
  },

  applyGlossaryToActiveJob: async () => {
    const { jobs, activeJobId, glossary } = get();
    const active = jobs.find((j) => j.id === activeJobId);
    if (!active) return 0;

    let appliedCount = 0;
    const updatedCues = active.cues.map((cue) => {
      const res = applyGlossaryToTranslatedText(
        cue.translatedText,
        glossary,
        cue.sourceLang ?? active.config.sourceLanguage,
        cue.targetLang ?? active.config.targetLanguage,
      );
      if (res.matchedTerms.length > 0 && res.text !== cue.translatedText) {
        appliedCount += res.matchedTerms.length;
      }
      return {
        ...cue,
        translatedText: res.text,
        glossaryMatches: res.matchedTerms,
      };
    });

    const updated: TranslationJob = { ...active, cues: updatedCues, updatedAt: Date.now() };
    await upsertJob(updated);
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === updated.id ? updated : j)) }));
    return appliedCount;
  },

  downloadModel: (modelId) => {
    const model = getModelById(modelId);
    if (!model) return;
    const { preferences } = get();

    if (preferences.strictOfflineMode) {
      get().pushToast({
        kind: 'warning',
        title: 'Strict Offline Mode Active',
        detail: 'Disable Strict Offline Mode in Privacy Center to download new model weights.',
      });
      return;
    }

    if (!isModelLicensePermitted(model, preferences.allowNonCommercialModels)) {
      get().pushToast({
        kind: 'warning',
        title: 'Non-Commercial License Blocked',
        detail: `${model.name} is licensed under ${model.license}. Enable Non-Commercial models in Settings to proceed.`,
      });
      return;
    }

    modelDownloadCoordinator.start(model);
  },

  pauseModelDownload: (modelId) => {
    modelDownloadCoordinator.pause(modelId);
  },

  cancelModelDownload: (modelId) => {
    modelDownloadCoordinator.cancel(modelId);
  },

  removeInstalledModel: async (modelId) => {
    await deleteInstalledModel(modelId);
    set((s) => ({
      installedModels: s.installedModels.filter((m) => m.modelId !== modelId),
    }));
    await get().refreshPrivacyAudit();
  },

  upsertGlossary: async (entry) => {
    await saveGlossaryEntry(entry);
    set((s) => ({
      glossary: [entry, ...s.glossary.filter((e) => e.id !== entry.id)].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      ),
    }));
    await get().refreshPrivacyAudit();
  },

  removeGlossary: async (id) => {
    await deleteGlossaryEntry(id);
    set((s) => ({ glossary: s.glossary.filter((e) => e.id !== id) }));
    await get().refreshPrivacyAudit();
  },

  importGlossaryBatch: async (entries) => {
    await Promise.all(entries.map((e) => saveGlossaryEntry(e)));
    const all = await loadGlossaryEntries();
    set({ glossary: all });
    await get().refreshPrivacyAudit();
  },

  clearTm: async () => {
    await clearTranslationMemory();
    set({ translationMemory: [] });
    await get().refreshPrivacyAudit();
  },

  clearHistory: async () => {
    await clearAllJobs();
    set({ jobs: [], activeJobId: null });
    await get().refreshPrivacyAudit();
  },

  wipeEverything: async () => {
    get().setActiveMediaFile(null);
    await wipeAllLocalData();
    set({
      jobs: [],
      activeJobId: null,
      installedModels: [],
      glossary: [],
      translationMemory: [],
      downloadProgress: {},
    });
    await get().refreshPrivacyAudit();
  },
}));
