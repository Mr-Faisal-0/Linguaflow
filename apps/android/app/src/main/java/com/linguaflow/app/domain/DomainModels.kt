package com.linguaflow.app.domain

import kotlinx.serialization.Serializable

enum class QualityProfile { FAST, BALANCED, MAX_QUALITY }

enum class ProcessingStage {
    IDLE,
    INSPECTING,
    EXTRACTING_AUDIO,
    RUNNING_VAD,
    TRANSCRIBING,
    TRANSLATING,
    GENERATING_SUBTITLES,
    COMPLETED,
    PAUSED,
    CANCELLED,
    FAILED
}

enum class JobStatus { QUEUED, RUNNING, PAUSED, COMPLETED, CANCELLED, FAILED }

enum class SubtitleFormat { SRT, VTT, ASS }

enum class CompatibilityTier {
    FULL,
    LIMITED,
    EXPERIMENTAL,
    DOWNLOAD_REQUIRED,
    UNSUPPORTED
}

@Serializable
data class LanguageInfo(
    val code: String,
    val iso639_3: String = "",
    val nllbCode: String? = null,
    val m2mCode: String? = null,
    val opusCode: String? = null,
    val whisperSupported: Boolean = true,
    val name: String,
    val nativeName: String,
    val script: String,
    val direction: String = "ltr",
    val asrAvailable: Boolean = true,
    val translationAvailable: Boolean = true,
    val supportedDirections: List<String> = emptyList(),
    val offlineModelAvailable: Boolean = true,
    val ttsAvailable: Boolean = false,
    val testedQualityStatus: String = "BASELINE",
    val region: String = "Global",
    val notes: String? = null
)

@Serializable
data class LanguagesPayload(
    val schemaVersion: Int = 1,
    val languages: List<LanguageInfo> = emptyList()
)

@Serializable
data class ModelArtifactFile(
    val relativePath: String,
    val url: String,
    val sizeBytes: Long,
    val sha256: String? = null
)

@Serializable
data class ModelCatalogEntry(
    val id: String,
    val name: String,
    val version: String,
    val task: String,
    val sourceUrl: String,
    val repoId: String,
    val license: String,
    val licenseUrl: String = "",
    val licenseClass: String,
    val commercialAllowed: Boolean = true,
    val supportedLanguages: List<String> = emptyList(),
    val supportedPairs: List<String>? = null,
    val requiredStorageBytes: Long,
    val estimatedRamMb: Int,
    val runtimes: List<String> = emptyList(),
    val quantization: String = "",
    val accelerators: List<String> = emptyList(),
    val sha256: String? = null,
    val checksumNote: String = "",
    val offlineCapable: Boolean = true,
    val profileTier: String = "BALANCED",
    val description: String = "",
    val knownLimitations: List<String> = emptyList(),
    val files: List<ModelArtifactFile> = emptyList()
)

@Serializable
data class CatalogPayload(
    val schemaVersion: Int = 1,
    val updatedAt: String = "",
    val models: List<ModelCatalogEntry> = emptyList()
)

data class SubtitleCue(
    val id: String,
    val index: Int,
    val startMs: Long,
    val endMs: Long,
    val sourceText: String,
    val translatedText: String,
    val speaker: String? = null,
    val sourceLang: String? = null,
    val targetLang: String? = null,
    val confidence: Double? = null
)

data class MediaMetadataInfo(
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long,
    val durationMs: Long,
    val width: Int? = null,
    val height: Int? = null,
    val hasVideo: Boolean = false,
    val hasAudio: Boolean = true
)

data class TranslationJob(
    val id: String,
    val title: String,
    val mediaUri: String?,
    val fileName: String,
    val sourceLanguage: String,
    val targetLanguage: String,
    val profile: QualityProfile,
    val status: JobStatus,
    val stage: ProcessingStage,
    val progress: Int,
    val processedChunks: Int,
    val totalChunks: Int,
    val activeAsrModelId: String? = null,
    val activeTranslationModelId: String? = null,
    val activeAccelerator: String? = null,
    val durationMs: Long = 0L,
    val cues: List<SubtitleCue> = emptyList(),
    val errorMessage: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

data class InstalledModelRecord(
    val modelId: String,
    val version: String,
    val state: String, // NOT_INSTALLED, DOWNLOADING, PAUSED, INSTALLED, FAILED
    val downloadedBytes: Long,
    val totalBytes: Long,
    val sha256Verified: Boolean,
    val localDir: String? = null,
    val error: String? = null
)

data class GlossaryEntry(
    val id: String,
    val sourceTerm: String,
    val targetTerm: String,
    val sourceLang: String = "*",
    val targetLang: String = "*",
    val caseSensitive: Boolean = false,
    val isProperNoun: Boolean = true
)

data class HardwareSnapshot(
    val apiLevel: Int,
    val cpuCores: Int,
    val abis: List<String>,
    val totalRamMb: Long,
    val availableRamMb: Long,
    val freeStorageBytes: Long,
    val nnapiAvailable: Boolean,
    val thermalStatusLabel: String,
    val nativeBridgeSummary: String,
    val onnxRuntimeVersion: String,
    val recommendedProfile: QualityProfile
)

data class UserPreferences(
    val darkTheme: Boolean = true,
    val defaultSourceLanguage: String = "auto",
    val defaultTargetLanguage: String = "en",
    val qualityProfile: QualityProfile = QualityProfile.BALANCED,
    val enableVad: Boolean = true,
    val enableGlossary: Boolean = true,
    val enablePunctuationRefinement: Boolean = true,
    val allowNonCommercialModels: Boolean = false,
    val strictOfflineMode: Boolean = false,
    val subtitleFontSizeSp: Float = 17f,
    val dualSubtitles: Boolean = true,
    val subtitleOffsetMs: Long = 0L
)
