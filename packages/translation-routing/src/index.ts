import type {
  HardwareCapabilities,
  ModelCatalogEntry,
  ModelRuntimeTarget,
  QualityProfile,
  TranslationMemoryRecord,
} from '@linguaflow/contracts';
import {
  evaluateLanguagePairCompatibility,
  getLanguageByCode,
} from '@linguaflow/language-registry';
import {
  COMPATIBILITY_PROFILES,
  MODEL_CATALOG,
  getModelById,
  isModelLicensePermitted,
} from '@linguaflow/model-registry';

export interface RouteSelectionRequest {
  sourceLanguage: string; // 'auto' or language code
  targetLanguage: string;
  profile: QualityProfile;
  runtime: 'web' | 'android';
  installedModelIds: ReadonlySet<string>;
  hardware?: HardwareCapabilities;
  preferredAsrModelId?: string;
  preferredTranslationModelId?: string;
  allowNonCommercialModels?: boolean;
  strictOfflineMode?: boolean;
}

export interface RoutePlan {
  asrModel: ModelCatalogEntry | null;
  translationModel: ModelCatalogEntry | null;
  fallbackTranslationModel: ModelCatalogEntry | null;
  useWhisperDirectTranslate: boolean;
  requiresTranslation: boolean;
  isOfflineReady: boolean;
  missingModels: ModelCatalogEntry[];
  blockedReason?: string;
  compatibilityTier: string;
  explanation: string;
}

function compatibleRuntimesForPlatform(platform: 'web' | 'android'): ModelRuntimeTarget[] {
  return platform === 'web'
    ? ['web_onnx', 'web_wasm']
    : ['android_onnx', 'android_cpp', 'android_litert'];
}

function modelSupportsRuntime(model: ModelCatalogEntry, platform: 'web' | 'android'): boolean {
  const allowed = compatibleRuntimesForPlatform(platform);
  return model.runtimes.some((r) => allowed.includes(r));
}

function modelFitsMemory(model: ModelCatalogEntry, hardware?: HardwareCapabilities): boolean {
  if (!hardware || hardware.estimatedRamGb === null) return true;
  const maxSafeMb = hardware.estimatedRamGb * 1024 * 0.65;
  return model.estimatedRamMb <= maxSafeMb;
}

export function selectAsrModel(req: RouteSelectionRequest): ModelCatalogEntry | null {
  const asrModels = MODEL_CATALOG.filter(
    (m) =>
      m.task === 'asr' &&
      modelSupportsRuntime(m, req.runtime) &&
      isModelLicensePermitted(m, Boolean(req.allowNonCommercialModels)),
  );

  if (req.preferredAsrModelId) {
    const preferred = asrModels.find((m) => m.id === req.preferredAsrModelId);
    if (preferred && (!req.strictOfflineMode || req.installedModelIds.has(preferred.id))) {
      return preferred;
    }
  }

  const profileOrder = COMPATIBILITY_PROFILES[req.profile]?.preferredAsr ?? ['whisper-base', 'whisper-tiny'];
  const ordered = [
    ...profileOrder
      .map((id) => asrModels.find((m) => m.id === id))
      .filter((m): m is ModelCatalogEntry => Boolean(m)),
    ...asrModels,
  ];

  const unique = ordered.filter((m, idx) => ordered.findIndex((x) => x.id === m.id) === idx);

  if (req.strictOfflineMode) {
    const installed = unique.find((m) => req.installedModelIds.has(m.id));
    if (installed) return installed;
  }

  // Prefer installed model matching profile/RAM, else first model fitting RAM
  const installedFit = unique.find(
    (m) => req.installedModelIds.has(m.id) && modelFitsMemory(m, req.hardware),
  );
  if (installedFit) return installedFit;

  return unique.find((m) => modelFitsMemory(m, req.hardware)) ?? unique[0] ?? null;
}

export function selectTranslationRoute(req: RouteSelectionRequest): RoutePlan {
  const allowNc = Boolean(req.allowNonCommercialModels);
  const strictOffline = Boolean(req.strictOfflineMode);
  const asrModel = selectAsrModel(req);

  const normalizedSource = req.sourceLanguage.toLowerCase();
  const normalizedTarget = req.targetLanguage.toLowerCase();

  if (!asrModel) {
    return {
      asrModel: null,
      translationModel: null,
      fallbackTranslationModel: null,
      useWhisperDirectTranslate: false,
      requiresTranslation: normalizedSource !== normalizedTarget,
      isOfflineReady: false,
      missingModels: [],
      blockedReason: strictOffline
        ? 'Strict Offline Mode is active and no ASR model is installed locally.'
        : 'No compatible ASR model available for this platform.',
      compatibilityTier: 'UNSUPPORTED',
      explanation: 'Install a Whisper ASR model in Model Library first.',
    };
  }

  // Auto-detect source language or same language
  if (normalizedSource === 'auto') {
    const candidateModels = MODEL_CATALOG.filter(
      (m) =>
        m.task === 'translation' &&
        modelSupportsRuntime(m, req.runtime) &&
        isModelLicensePermitted(m, allowNc) &&
        (m.supportedLanguages.includes(normalizedTarget) || m.supportedLanguages.includes('*')),
    );
    const preferredInstalled = req.preferredTranslationModelId
      ? candidateModels.find((m) => m.id === req.preferredTranslationModelId)
      : undefined;
    const multilingualFallback = candidateModels.find((m) => !m.supportedPairs?.length);
    const chosen = preferredInstalled ?? multilingualFallback ?? candidateModels[0] ?? null;
    const useWhisperDirect = normalizedTarget === 'en' && !chosen;
    const missing: ModelCatalogEntry[] = [];
    if (!req.installedModelIds.has(asrModel.id)) missing.push(asrModel);
    if (chosen && !req.installedModelIds.has(chosen.id)) missing.push(chosen);

    return {
      asrModel,
      translationModel: chosen,
      fallbackTranslationModel: normalizedTarget === 'en' ? asrModel : null,
      useWhisperDirectTranslate: useWhisperDirect,
      requiresTranslation: true,
      isOfflineReady: missing.length === 0,
      missingModels: missing,
      compatibilityTier: chosen ? 'FULL' : useWhisperDirect ? 'LIMITED' : 'DOWNLOAD_REQUIRED',
      explanation: chosen
        ? `Auto-detect source -> ${getLanguageByCode(normalizedTarget)?.name ?? normalizedTarget} via ${asrModel.name} + ${chosen.name} (or pair-specific OPUS-MT once language is detected).`
        : `Auto-detect speech -> English via ${asrModel.name}.`,
    };
  }

  if (normalizedSource === normalizedTarget) {
    const missing = req.installedModelIds.has(asrModel.id) ? [] : [asrModel];
    return {
      asrModel,
      translationModel: null,
      fallbackTranslationModel: null,
      useWhisperDirectTranslate: false,
      requiresTranslation: false,
      isOfflineReady: missing.length === 0,
      missingModels: missing,
      compatibilityTier: 'FULL',
      explanation: `Source and target are both ${getLanguageByCode(normalizedSource)?.name ?? normalizedSource}; direct transcription only.`,
    };
  }

  const runtimeCatalog = MODEL_CATALOG.filter((m) => modelSupportsRuntime(m, req.runtime));
  const compat = evaluateLanguagePairCompatibility(
    normalizedSource,
    normalizedTarget,
    runtimeCatalog,
    req.installedModelIds,
    { allowNonCommercial: allowNc },
  );

  // Check explicit preference override if valid & permitted
  let primaryModel = compat.recommendedModelId ? getModelById(compat.recommendedModelId) ?? null : null;
  if (req.preferredTranslationModelId) {
    const pref = getModelById(req.preferredTranslationModelId);
    if (pref && pref.task === 'translation' && isModelLicensePermitted(pref, allowNc)) {
      const pairKey = `${normalizedSource}-${normalizedTarget}`;
      const coversPair =
        pref.supportedPairs?.includes(pairKey) ||
        (!pref.supportedPairs?.length &&
          pref.supportedLanguages.includes(normalizedSource) &&
          pref.supportedLanguages.includes(normalizedTarget));
      if (coversPair) {
        primaryModel = pref;
      }
    }
  }

  const fallbackModel = compat.fallbackModelId ? getModelById(compat.fallbackModelId) ?? null : null;

  if (compat.tier === 'UNSUPPORTED' || !primaryModel) {
    return {
      asrModel,
      translationModel: null,
      fallbackTranslationModel: null,
      useWhisperDirectTranslate: false,
      requiresTranslation: true,
      isOfflineReady: false,
      missingModels: req.installedModelIds.has(asrModel.id) ? [] : [asrModel],
      blockedReason: compat.reason,
      compatibilityTier: compat.tier,
      explanation: compat.reason,
    };
  }

  const isWhisperOnlyFallback = primaryModel.task === 'asr';
  const translationModel = isWhisperOnlyFallback ? null : primaryModel;
  const missing: ModelCatalogEntry[] = [];
  if (!req.installedModelIds.has(asrModel.id)) missing.push(asrModel);
  if (translationModel && !req.installedModelIds.has(translationModel.id)) {
    missing.push(translationModel);
  }

  if (strictOffline && missing.length > 0) {
    return {
      asrModel,
      translationModel,
      fallbackTranslationModel: fallbackModel,
      useWhisperDirectTranslate: isWhisperOnlyFallback,
      requiresTranslation: true,
      isOfflineReady: false,
      missingModels: missing,
      blockedReason: `Strict Offline Mode enabled: missing ${missing.map((m) => m.name).join(', ')}.`,
      compatibilityTier: compat.tier,
      explanation: compat.reason,
    };
  }

  return {
    asrModel,
    translationModel,
    fallbackTranslationModel: fallbackModel,
    useWhisperDirectTranslate: isWhisperOnlyFallback,
    requiresTranslation: true,
    isOfflineReady: missing.length === 0,
    missingModels: missing,
    compatibilityTier: compat.tier,
    explanation: compat.reason,
  };
}

export function makeTranslationMemoryKey(
  sourceLang: string,
  targetLang: string,
  modelId: string,
  sourceText: string,
): string {
  const normalizedText = sourceText.replace(/\s+/g, ' ').trim().toLowerCase();
  return `${sourceLang.toLowerCase()}:${targetLang.toLowerCase()}:${modelId}:${normalizedText}`;
}

export function buildContextPromptWindow(
  segments: readonly string[],
  index: number,
): { previous: string | null; current: string; next: string | null } {
  return {
    previous: index > 0 ? (segments[index - 1] ?? null) : null,
    current: segments[index] ?? '',
    next: index + 1 < segments.length ? (segments[index + 1] ?? null) : null,
  };
}

export class InMemoryTranslationCache {
  private readonly store = new Map<string, TranslationMemoryRecord>();
  private readonly maxEntries: number;

  constructor(maxEntries = 5000) {
    this.maxEntries = maxEntries;
  }

  get(sourceLang: string, targetLang: string, modelId: string, sourceText: string): TranslationMemoryRecord | undefined {
    const key = makeTranslationMemoryKey(sourceLang, targetLang, modelId, sourceText);
    const existing = this.store.get(key);
    if (existing) {
      existing.hitCount += 1;
      existing.lastUsedAt = Date.now();
    }
    return existing;
  }

  set(sourceLang: string, targetLang: string, modelId: string, sourceText: string, translatedText: string): TranslationMemoryRecord {
    const key = makeTranslationMemoryKey(sourceLang, targetLang, modelId, sourceText);
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    const now = Date.now();
    const record: TranslationMemoryRecord = {
      key,
      sourceLang,
      targetLang,
      sourceText: sourceText.trim(),
      translatedText: translatedText.trim(),
      modelId,
      hitCount: 1,
      createdAt: now,
      lastUsedAt: now,
    };
    this.store.set(key, record);
    return record;
  }

  size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}
