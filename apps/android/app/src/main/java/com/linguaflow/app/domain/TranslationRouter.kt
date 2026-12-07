package com.linguaflow.app.domain

data class PairCompatibilityResult(
    val sourceCode: String,
    val targetCode: String,
    val tier: CompatibilityTier,
    val recommendedModelId: String?,
    val fallbackModelId: String?,
    val reason: String,
    val requiresDownload: Boolean
)

data class AndroidRoutePlan(
    val asrModel: ModelCatalogEntry?,
    val translationModel: ModelCatalogEntry?,
    val useWhisperDirectToEnglish: Boolean,
    val requiresTranslation: Boolean,
    val isOfflineReady: Boolean,
    val missingModels: List<ModelCatalogEntry>,
    val blockedReason: String?,
    val explanation: String
)

object TranslationRouter {

    private val androidRuntimes = setOf("android_onnx", "android_cpp", "android_litert")

    fun isModelCompatibleWithAndroid(model: ModelCatalogEntry): Boolean {
        return model.runtimes.any { it in androidRuntimes }
    }

    fun isLicensePermitted(model: ModelCatalogEntry, allowNonCommercial: Boolean): Boolean {
        if (model.licenseClass == "RESTRICTED") return false
        return model.commercialAllowed || allowNonCommercial
    }

    fun evaluatePairCompatibility(
        sourceCode: String,
        targetCode: String,
        languages: List<LanguageInfo>,
        catalog: List<ModelCatalogEntry>,
        installedIds: Set<String>,
        allowNonCommercial: Boolean
    ): PairCompatibilityResult {
        val src = languages.find { it.code.equals(sourceCode, ignoreCase = true) }
        val tgt = languages.find { it.code.equals(targetCode, ignoreCase = true) }

        if (src == null || tgt == null) {
            return PairCompatibilityResult(
                sourceCode = sourceCode,
                targetCode = targetCode,
                tier = CompatibilityTier.UNSUPPORTED,
                recommendedModelId = null,
                fallbackModelId = null,
                reason = "Unknown language code.",
                requiresDownload = false
            )
        }

        if (src.code == tgt.code) {
            return PairCompatibilityResult(
                sourceCode = src.code,
                targetCode = tgt.code,
                tier = CompatibilityTier.FULL,
                recommendedModelId = null,
                fallbackModelId = null,
                reason = "Same source and target language; transcription only.",
                requiresDownload = false
            )
        }

        val pairKey = "${src.code}-${tgt.code}"
        val permitted = catalog.filter {
            it.task == "translation" &&
                isModelCompatibleWithAndroid(it) &&
                isLicensePermitted(it, allowNonCommercial)
        }

        val dedicated = permitted.filter { it.supportedPairs?.contains(pairKey) == true }
        val multilingual = permitted.filter {
            it.supportedPairs.isNullOrEmpty() &&
                (it.supportedLanguages.contains("*") ||
                    (it.supportedLanguages.contains(src.code) && it.supportedLanguages.contains(tgt.code)))
        }

        val candidates = dedicated + multilingual
        val best = candidates.firstOrNull { it.id in installedIds } ?: candidates.firstOrNull()
        val fallback = candidates.firstOrNull { it.id != best?.id }
        val canWhisperToEn = tgt.code == "en" && src.whisperSupported

        if (best == null && !canWhisperToEn) {
            val ncModel = catalog.firstOrNull {
                it.task == "translation" && !it.commercialAllowed &&
                    (it.supportedLanguages.contains("*") ||
                        (it.supportedLanguages.contains(src.code) && it.supportedLanguages.contains(tgt.code)))
            }
            return PairCompatibilityResult(
                sourceCode = src.code,
                targetCode = tgt.code,
                tier = CompatibilityTier.UNSUPPORTED,
                recommendedModelId = null,
                fallbackModelId = null,
                reason = if (ncModel != null) {
                    "Requires Non-Commercial opt-in (${ncModel.name}, ${ncModel.license}) in Settings."
                } else {
                    "No offline translation model supports ${src.name} -> ${tgt.name}."
                },
                requiresDownload = false
            )
        }

        val requiresDownload = best?.let { it.id !in installedIds } ?: false
        val tier = when {
            src.testedQualityStatus == "EXPERIMENTAL" || tgt.testedQualityStatus == "EXPERIMENTAL" ->
                CompatibilityTier.EXPERIMENTAL
            best == null && canWhisperToEn -> CompatibilityTier.LIMITED
            requiresDownload -> CompatibilityTier.DOWNLOAD_REQUIRED
            else -> CompatibilityTier.FULL
        }

        val reason = buildString {
            if (best != null) {
                append(best.name)
                append(if (requiresDownload) " · Download required" else " · Ready offline")
            } else {
                append("Whisper speech-to-English fallback")
            }
        }

        return PairCompatibilityResult(
            sourceCode = src.code,
            targetCode = tgt.code,
            tier = tier,
            recommendedModelId = best?.id,
            fallbackModelId = fallback?.id,
            reason = reason,
            requiresDownload = requiresDownload
        )
    }

    fun selectRoute(
        sourceLanguage: String,
        targetLanguage: String,
        profile: QualityProfile,
        languages: List<LanguageInfo>,
        catalog: List<ModelCatalogEntry>,
        installedIds: Set<String>,
        allowNonCommercial: Boolean,
        strictOfflineMode: Boolean
    ): AndroidRoutePlan {
        val asrCandidates = catalog.filter {
            it.task == "asr" &&
                isModelCompatibleWithAndroid(it) &&
                isLicensePermitted(it, allowNonCommercial)
        }
        val preferredIds = when (profile) {
            QualityProfile.FAST -> listOf("whisper-tiny", "whisper-base", "whisper-small", "whisper-cpp-base-q5_1")
            QualityProfile.BALANCED -> listOf("whisper-base", "whisper-tiny", "whisper-small", "whisper-cpp-base-q5_1")
            QualityProfile.MAX_QUALITY -> listOf("whisper-small", "whisper-base", "whisper-tiny", "whisper-cpp-small-q5_1", "whisper-cpp-base-q5_1")
        }
        val orderedAsr = preferredIds.mapNotNull { id -> asrCandidates.find { it.id == id } } +
            asrCandidates.filter { it.id !in preferredIds }
        // Prioritize ONNX Whisper models ahead of whisper.cpp GGML weights while libwhisper.so is optional.
        val onnxAsr = orderedAsr.filter { it.runtimes.contains("android_onnx") }
        val asrModel = onnxAsr.firstOrNull { it.id in installedIds }
            ?: onnxAsr.firstOrNull()
            ?: orderedAsr.firstOrNull { it.id in installedIds }
            ?: orderedAsr.firstOrNull()

        if (asrModel == null) {
            return AndroidRoutePlan(
                asrModel = null,
                translationModel = null,
                useWhisperDirectToEnglish = false,
                requiresTranslation = sourceLanguage != targetLanguage,
                isOfflineReady = false,
                missingModels = emptyList(),
                blockedReason = "No Android ASR model available.",
                explanation = "Download a Whisper ASR model in Model Library."
            )
        }

        if (sourceLanguage.equals(targetLanguage, ignoreCase = true)) {
            val missing = if (asrModel.id in installedIds) emptyList() else listOf(asrModel)
            return AndroidRoutePlan(
                asrModel = asrModel,
                translationModel = null,
                useWhisperDirectToEnglish = false,
                requiresTranslation = false,
                isOfflineReady = missing.isEmpty(),
                missingModels = missing,
                blockedReason = if (strictOfflineMode && missing.isNotEmpty()) "Strict Offline Mode requires installing ${asrModel.name}." else null,
                explanation = "Direct transcription (${asrModel.name})."
            )
        }

        if (sourceLanguage == "auto") {
            val multi = catalog.firstOrNull {
                it.task == "translation" &&
                    isModelCompatibleWithAndroid(it) &&
                    isLicensePermitted(it, allowNonCommercial) &&
                    it.supportedPairs.isNullOrEmpty() &&
                    (it.supportedLanguages.contains(targetLanguage) || it.supportedLanguages.contains("*"))
            }
            val missing = buildList {
                if (asrModel.id !in installedIds) add(asrModel)
                if (multi != null && multi.id !in installedIds) add(multi)
            }
            val blocked = if (strictOfflineMode && missing.isNotEmpty()) {
                "Strict Offline Mode enabled: missing ${missing.joinToString { it.name }}."
            } else null
            return AndroidRoutePlan(
                asrModel = asrModel,
                translationModel = multi,
                useWhisperDirectToEnglish = targetLanguage == "en" && multi == null,
                requiresTranslation = true,
                isOfflineReady = missing.isEmpty(),
                missingModels = missing,
                blockedReason = blocked,
                explanation = "Auto-detect speech via ${asrModel.name}" + (multi?.let { " + ${it.name}" } ?: "")
            )
        }

        val compat = evaluatePairCompatibility(
            sourceLanguage,
            targetLanguage,
            languages,
            catalog,
            installedIds,
            allowNonCommercial
        )
        val transModel = compat.recommendedModelId?.let { id -> catalog.find { it.id == id } }
        val useDirectEn = transModel == null && targetLanguage == "en"
        val missing = buildList {
            if (asrModel.id !in installedIds) add(asrModel)
            if (transModel != null && transModel.id !in installedIds) add(transModel)
        }

        val blocked = when {
            compat.tier == CompatibilityTier.UNSUPPORTED -> compat.reason
            strictOfflineMode && missing.isNotEmpty() ->
                "Strict Offline Mode active: install ${missing.joinToString { it.name }} first."
            else -> null
        }

        return AndroidRoutePlan(
            asrModel = asrModel,
            translationModel = transModel,
            useWhisperDirectToEnglish = useDirectEn,
            requiresTranslation = true,
            isOfflineReady = missing.isEmpty(),
            missingModels = missing,
            blockedReason = blocked,
            explanation = compat.reason
        )
    }

    fun inferProbableSourceLanguage(sampleText: String, targetLanguage: String): String {
        for (ch in sampleText) {
            val block = Character.UnicodeBlock.of(ch)
            when (block) {
                Character.UnicodeBlock.DEVANAGARI -> return "hi"
                Character.UnicodeBlock.BENGALI -> return "bn"
                Character.UnicodeBlock.TAMIL -> return "ta"
                Character.UnicodeBlock.TELUGU -> return "te"
                Character.UnicodeBlock.GUJARATI -> return "gu"
                Character.UnicodeBlock.KANNADA -> return "kn"
                Character.UnicodeBlock.MALAYALAM -> return "ml"
                Character.UnicodeBlock.GURMUKHI -> return "pa"
                Character.UnicodeBlock.ARABIC -> return "ar"
                Character.UnicodeBlock.HEBREW -> return "he"
                Character.UnicodeBlock.HIRAGANA, Character.UnicodeBlock.KATAKANA -> return "ja"
                Character.UnicodeBlock.HANGUL_SYLLABLES, Character.UnicodeBlock.HANGUL_JAMO -> return "ko"
                Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS -> return "zh"
                Character.UnicodeBlock.CYRILLIC -> return "ru"
                Character.UnicodeBlock.GREEK -> return "el"
                Character.UnicodeBlock.THAI -> return "th"
            }
        }
        val lower = sampleText.lowercase()
        if (lower.any { it in "äöüß" }) return "de"
        if (lower.any { it in "éèêëàâçùûîïœ" }) return "fr"
        if (lower.any { it in "ñ¿¡áíóúü" }) return "es"
        return if (targetLanguage.equals("en", ignoreCase = true)) "de" else "en"
    }
}
