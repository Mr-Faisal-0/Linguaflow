export type QualityProfile = 'FAST' | 'BALANCED' | 'MAX_QUALITY';

export type ProcessingStage =
  | 'IDLE'
  | 'INSPECTING'
  | 'EXTRACTING_AUDIO'
  | 'RUNNING_VAD'
  | 'TRANSCRIBING'
  | 'TRANSLATING'
  | 'GENERATING_SUBTITLES'
  | 'COMPLETED'
  | 'PAUSED'
  | 'CANCELLED'
  | 'FAILED';

export type JobStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED';

export type ErrorCategory =
  | 'UNSUPPORTED_FORMAT'
  | 'PERMISSION_DENIED'
  | 'MODEL_NOT_INSTALLED'
  | 'MODEL_CHECKSUM_MISMATCH'
  | 'MODEL_LICENSE_BLOCKED'
  | 'OUT_OF_MEMORY'
  | 'STORAGE_FULL'
  | 'THERMAL_THROTTLE'
  | 'NETWORK_UNAVAILABLE'
  | 'RUNTIME_FAILURE'
  | 'UNSUPPORTED_LANGUAGE_PAIR'
  | 'CANCELLED';

export interface LinguaflowError {
  category: ErrorCategory;
  message: string;
  recoverable: boolean;
  suggestion?: string;
  cause?: string;
}

export type SubtitleFormat = 'srt' | 'vtt' | 'ass';

export interface SubtitleCue {
  id: string;
  index: number;
  startMs: number;
  endMs: number;
  sourceText: string;
  translatedText: string;
  speaker?: string;
  sourceLang?: string;
  targetLang?: string;
  /**
   * Calibrated confidence from the model if supported, otherwise null.
   * Never fabricated.
   */
  confidence: number | null;
  /**
   * Optional heuristic metadata clearly marked as non-calibrated.
   */
  heuristicScore?: {
    kind: 'vad-energy' | 'token-length-ratio';
    value: number;
  } | null;
  alternatives?: string[];
  glossaryMatches?: string[];
}

export interface SubtitleTrack {
  id: string;
  languageCode: string;
  languageName: string;
  label: string;
  isSource: boolean;
  cues: SubtitleCue[];
  createdAt: number;
  updatedAt: number;
  modelId?: string;
}

export interface SubtitleAppearanceConfig {
  fontSizePx: number;
  textColor: string;
  secondaryColor: string;
  backgroundOpacity: number;
  position: 'bottom' | 'top';
  dualSubtitles: boolean;
  showSourceTranscript: boolean;
  showTranslatedSubtitles: boolean;
  showSpeakerLabels: boolean;
  offsetMs: number;
}

export interface SubtitleLineDiagnostic {
  cueId: string;
  index: number;
  charsPerSecond: number;
  maxLineLength: number;
  lineCount: number;
  durationMs: number;
  overlapNext: boolean;
  warnings: Array<'TOO_FAST_CPS' | 'LINE_TOO_LONG' | 'TOO_MANY_LINES' | 'TOO_SHORT_DURATION' | 'OVERLAPS_NEXT'>;
}

export interface MediaStreamTrackInfo {
  type: 'video' | 'audio' | 'subtitle';
  codec?: string;
  language?: string;
  channels?: number;
  sampleRate?: number;
}

export interface MediaMetadata {
  fileName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationSec: number;
  width?: number;
  height?: number;
  hasVideo: boolean;
  hasAudio: boolean;
  containerFormat: string;
  tracks: MediaStreamTrackInfo[];
}

export interface JobStageMetrics {
  stage: ProcessingStage;
  startedAt: number;
  completedAt?: number;
  durationMs?: number;
}

export interface TranslationConfig {
  sourceLanguage: string; // 'auto' or BCP-47/ISO-639-1 code
  targetLanguage: string;
  additionalTargetLanguages?: string[];
  profile: QualityProfile;
  asrModelId?: string;
  translationModelId?: string;
  enableVad: boolean;
  enableContextWindow: boolean;
  enableGlossary: boolean;
  enablePunctuationRefinement: boolean;
  enableDiarization: boolean;
  allowNonCommercialModels: boolean;
  strictOfflineMode: boolean;
  chunkDurationSec: number;
  chunkOverlapSec: number;
}

export interface TranslationJob {
  id: string;
  title: string;
  sourceKind: 'file' | 'live_mic' | 'live_system';
  mediaMetadata?: MediaMetadata;
  config: TranslationConfig;
  status: JobStatus;
  stage: ProcessingStage;
  progress: number; // 0..100
  processedChunks: number;
  totalChunks: number;
  detectedSourceLanguage?: string;
  activeAsrModelId?: string;
  activeTranslationModelId?: string;
  activeAccelerator?: string;
  cues: SubtitleCue[];
  additionalTracks?: SubtitleTrack[];
  stageMetrics: JobStageMetrics[];
  error?: LinguaflowError;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface GlossaryEntry {
  id: string;
  sourceTerm: string;
  targetTerm: string;
  sourceLang: string; // '*' for any
  targetLang: string; // '*' for any
  caseSensitive: boolean;
  isProperNoun: boolean;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface GlossaryDocument {
  schemaVersion: 1;
  exportedAt: string;
  entries: GlossaryEntry[];
}

export type ScriptDirection = 'ltr' | 'rtl';

export type CompatibilityTier =
  | 'FULL'
  | 'LIMITED'
  | 'EXPERIMENTAL'
  | 'DOWNLOAD_REQUIRED'
  | 'UNSUPPORTED';

export type TestedQualityStatus = 'VERIFIED' | 'BASELINE' | 'EXPERIMENTAL' | 'UNTESTED';

export interface LanguageInfo {
  code: string;
  iso639_3: string;
  nllbCode?: string;
  m2mCode?: string;
  opusCode?: string;
  whisperSupported: boolean;
  name: string;
  nativeName: string;
  script: string;
  direction: ScriptDirection;
  asrAvailable: boolean;
  translationAvailable: boolean;
  supportedDirections: Array<'to_en' | 'from_en' | 'many_to_many'>;
  offlineModelAvailable: boolean;
  ttsAvailable: boolean;
  testedQualityStatus: TestedQualityStatus;
  region: string;
  notes?: string;
}

export interface LanguagePairCompatibility {
  sourceCode: string;
  targetCode: string;
  tier: CompatibilityTier;
  recommendedModelId: string | null;
  fallbackModelId: string | null;
  directModelAvailable: boolean;
  requiresPivot: boolean;
  pivotLanguage?: string;
  reason: string;
  requiresDownload: boolean;
}

export type ModelTask = 'asr' | 'translation' | 'vad' | 'tts' | 'diarization';

export type ModelRuntimeTarget = 'web_onnx' | 'web_wasm' | 'android_onnx' | 'android_cpp' | 'android_litert';

export type ModelLicenseClass =
  | 'PERMISSIVE_COMMERCIAL'
  | 'ATTRIBUTION_COMMERCIAL'
  | 'NON_COMMERCIAL'
  | 'RESTRICTED';

export interface ModelArtifactFile {
  relativePath: string;
  url: string;
  sizeBytes: number;
  sha256: string | null; // null if remote multi-file repo verified via manifest/ETag at download time
}

export interface ModelCatalogEntry {
  id: string;
  name: string;
  version: string;
  task: ModelTask;
  sourceUrl: string;
  repoId: string;
  license: string;
  licenseUrl: string;
  licenseClass: ModelLicenseClass;
  commercialAllowed: boolean;
  supportedLanguages: string[]; // '*' for multilingual or ISO codes
  supportedPairs?: string[]; // e.g. ['de-en', 'en-hi']
  requiredStorageBytes: number;
  estimatedRamMb: number;
  runtimes: ModelRuntimeTarget[];
  quantization: string;
  accelerators: Array<'cpu' | 'wasm' | 'webgpu' | 'nnapi' | 'vulkan' | 'metal' | 'npu'>;
  sha256: string | null;
  checksumNote: string;
  offlineCapable: boolean;
  profileTier: QualityProfile;
  description: string;
  knownLimitations: string[];
  files?: ModelArtifactFile[];
}

export type ModelInstallState =
  | 'NOT_INSTALLED'
  | 'DOWNLOADING'
  | 'PAUSED'
  | 'VERIFYING'
  | 'INSTALLED'
  | 'FAILED';

export interface InstalledModelRecord {
  modelId: string;
  version: string;
  state: ModelInstallState;
  downloadedBytes: number;
  totalBytes: number;
  sha256Verified: boolean;
  computedSha256?: string;
  storageBackend: 'cache_api' | 'opfs' | 'indexeddb' | 'android_app_files';
  installedAt?: number;
  lastUsedAt?: number;
  localPath?: string;
  error?: string;
}

export interface ModelDownloadProgress {
  modelId: string;
  file?: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  bytesPerSec: number;
  stage: 'downloading' | 'verifying' | 'storing' | 'paused' | 'completed' | 'failed';
  error?: string;
}

export interface HardwareCapabilities {
  platform: 'web' | 'android' | 'node';
  webgpuAvailable: boolean;
  webgpuAdapterName?: string;
  wasmAvailable: boolean;
  wasmSimdAvailable: boolean;
  sharedArrayBufferAvailable: boolean;
  opfsAvailable: boolean;
  indexedDbAvailable: boolean;
  mediaRecorderAvailable: boolean;
  displayMediaAudioSupported: boolean;
  speechSynthesisAvailable: boolean;
  cpuCores: number;
  estimatedRamGb: number | null;
  storageQuotaBytes: number | null;
  storageUsedBytes: number | null;
  activeAccelerators: string[];
  recommendedProfile: QualityProfile;
  warnings: string[];
  checkedAt: number;
}

export interface TranslationMemoryRecord {
  key: string; // `${sourceLang}:${targetLang}:${modelId}:${normalizedText}`
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  modelId: string;
  hitCount: number;
  createdAt: number;
  lastUsedAt: number;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  defaultSourceLanguage: string;
  defaultTargetLanguage: string;
  qualityProfile: QualityProfile;
  preferredAsrModelId: string;
  preferredTranslationModelId: string;
  enableVad: boolean;
  enableContextWindow: boolean;
  enableGlossary: boolean;
  enablePunctuationRefinement: boolean;
  enableDiarization: boolean;
  allowNonCommercialModels: boolean;
  strictOfflineMode: boolean;
  subtitleAppearance: SubtitleAppearanceConfig;
  autoDeleteTempBuffers: boolean;
  maxWorkerThreads: number;
}

export interface PrivacyAuditReport {
  localMediaBytes: number;
  installedModelBytes: number;
  subtitleAndHistoryBytes: number;
  translationMemoryCount: number;
  glossaryCount: number;
  strictOfflineMode: boolean;
  externalTelemetryEnabled: false;
  cloudAccountRequired: false;
  lastTempCleanupAt?: number;
}

/**
 * Backend abstraction that operates local-first by default and allows optional
 * future remote synchronization or remote offload without ever requiring either.
 */
export interface BackendExecutionProvider {
  readonly id: string;
  readonly isRemote: boolean;
  isAvailable(): Promise<boolean>;
  syncProjectMetadata?(job: TranslationJob): Promise<void>;
}
