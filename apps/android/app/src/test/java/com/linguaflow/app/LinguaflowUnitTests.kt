package com.linguaflow.app

import com.linguaflow.app.core.ModelVerifier
import com.linguaflow.app.domain.CompatibilityTier
import com.linguaflow.app.domain.GlossaryEntry
import com.linguaflow.app.domain.GlossaryProcessor
import com.linguaflow.app.domain.LanguageInfo
import com.linguaflow.app.domain.ModelCatalogEntry
import com.linguaflow.app.domain.QualityProfile
import com.linguaflow.app.domain.SubtitleCodec
import com.linguaflow.app.domain.SubtitleCue
import com.linguaflow.app.domain.SubtitleFormat
import com.linguaflow.app.domain.TranslationRouter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LinguaflowUnitTests {

    @Test
    fun subtitleSrtRoundTripPreservesUnicodeScripts() {
        val cues = listOf(
            SubtitleCue(
                id = "c1",
                index = 1,
                startMs = 1250L,
                endMs = 4500L,
                sourceText = "Guten Tag, München!",
                translatedText = "नमस्ते और السلام عليكم 日本語"
            )
        )
        val srt = SubtitleCodec.serialize(cues, SubtitleFormat.SRT, dualMode = false)
        val parsed = SubtitleCodec.parseSrt(srt)
        assertEquals(1, parsed.size)
        assertEquals(1250L, parsed[0].startMs)
        assertEquals(4500L, parsed[0].endMs)
        assertEquals("नमस्ते और السلام عليكم 日本語", parsed[0].translatedText)
    }

    @Test
    fun subtitleOffsetShiftClampsAtZero() {
        val cues = listOf(
            SubtitleCue("1", 1, 200L, 1200L, "", "Hello")
        )
        val shifted = SubtitleCodec.shiftOffset(cues, -500L)
        assertEquals(0L, shifted[0].startMs)
        assertEquals(1000L, shifted[0].endMs)
    }

    @Test
    fun glossaryEnforcesProperNounsAndRefinesPunctuation() {
        val entries = listOf(
            GlossaryEntry("g1", "Kurosawa", "Akira Kurosawa", "*", "*", false, true)
        )
        val updated = GlossaryProcessor.applyGlossary("Directed by kurosawa today", entries, "ja", "en")
        assertEquals("Directed by Akira Kurosawa today", updated)
        val punct = GlossaryProcessor.refinePunctuation("who is there", "Wer ist da?", "en")
        assertEquals("Who is there?", punct)
    }

    @Test
    fun routerBlocksNonCommercialModelsUnlessOptedIn() {
        val langs = listOf(
            LanguageInfo(code = "en", name = "English", nativeName = "English", script = "Latin"),
            LanguageInfo(code = "te", name = "Telugu", nativeName = "తెలుగు", script = "Telugu")
        )
        val catalog = listOf(
            ModelCatalogEntry(
                id = "whisper-tiny",
                name = "Whisper Tiny",
                version = "1.0.0",
                task = "asr",
                sourceUrl = "https://huggingface.co/onnx-community/whisper-tiny",
                repoId = "onnx-community/whisper-tiny",
                license = "MIT",
                licenseClass = "PERMISSIVE_COMMERCIAL",
                commercialAllowed = true,
                requiredStorageBytes = 40_000_000L,
                estimatedRamMb = 380,
                runtimes = listOf("android_onnx")
            ),
            ModelCatalogEntry(
                id = "nllb-200-distilled-600m",
                name = "NLLB-200",
                version = "1.0.0",
                task = "translation",
                sourceUrl = "https://huggingface.co/Xenova/nllb-200-distilled-600M",
                repoId = "Xenova/nllb-200-distilled-600M",
                license = "CC-BY-NC-4.0",
                licenseClass = "NON_COMMERCIAL",
                commercialAllowed = false,
                supportedLanguages = listOf("en", "te"),
                requiredStorageBytes = 890_000_000L,
                estimatedRamMb = 2400,
                runtimes = listOf("android_onnx")
            )
        )

        val blocked = TranslationRouter.evaluatePairCompatibility(
            "en", "te", langs, catalog, emptySet(), allowNonCommercial = false
        )
        assertEquals(CompatibilityTier.UNSUPPORTED, blocked.tier)

        val allowed = TranslationRouter.selectRoute(
            "en", "te", QualityProfile.BALANCED, langs, catalog, setOf("whisper-tiny", "nllb-200-distilled-600m"),
            allowNonCommercial = true, strictOfflineMode = true
        )
        assertNotNull(allowed.translationModel)
        assertEquals("nllb-200-distilled-600m", allowed.translationModel?.id)
    }

    @Test
    fun routerPrioritizesOnnxWhisperAheadOfGgml() {
        val langs = listOf(
            LanguageInfo(code = "de", name = "German", nativeName = "Deutsch", script = "Latin"),
            LanguageInfo(code = "en", name = "English", nativeName = "English", script = "Latin")
        )
        val catalog = listOf(
            ModelCatalogEntry(
                id = "whisper-cpp-base-q5_1",
                name = "whisper.cpp GGML Base",
                version = "1.7.4",
                task = "asr",
                sourceUrl = "https://huggingface.co/ggerganov/whisper.cpp",
                repoId = "ggerganov/whisper.cpp",
                license = "MIT",
                licenseClass = "PERMISSIVE_COMMERCIAL",
                commercialAllowed = true,
                requiredStorageBytes = 59_707_625L,
                estimatedRamMb = 320,
                runtimes = listOf("android_cpp")
            ),
            ModelCatalogEntry(
                id = "whisper-base",
                name = "Whisper Base (Quantized ONNX)",
                version = "1.0.0",
                task = "asr",
                sourceUrl = "https://huggingface.co/onnx-community/whisper-base",
                repoId = "onnx-community/whisper-base",
                license = "MIT",
                licenseClass = "PERMISSIVE_COMMERCIAL",
                commercialAllowed = true,
                requiredStorageBytes = 76_894_629L,
                estimatedRamMb = 580,
                runtimes = listOf("android_onnx")
            ),
            ModelCatalogEntry(
                id = "whisper-small",
                name = "Whisper Small (Quantized ONNX)",
                version = "1.0.0",
                task = "asr",
                sourceUrl = "https://huggingface.co/onnx-community/whisper-small",
                repoId = "onnx-community/whisper-small",
                license = "MIT",
                licenseClass = "PERMISSIVE_COMMERCIAL",
                commercialAllowed = true,
                requiredStorageBytes = 249_077_005L,
                estimatedRamMb = 1450,
                runtimes = listOf("android_onnx")
            )
        )

        // Even if only whisper-cpp GGML is downloaded, BALANCED picks runnable ONNX Whisper Base
        val balanced = TranslationRouter.selectRoute(
            "de", "en", QualityProfile.BALANCED, langs, catalog, setOf("whisper-cpp-base-q5_1"),
            allowNonCommercial = false, strictOfflineMode = false
        )
        assertEquals("whisper-base", balanced.asrModel?.id)

        val maxQuality = TranslationRouter.selectRoute(
            "de", "en", QualityProfile.MAX_QUALITY, langs, catalog, setOf("whisper-cpp-base-q5_1"),
            allowNonCommercial = false, strictOfflineMode = false
        )
        assertEquals("whisper-small", maxQuality.asrModel?.id)

        assertEquals("hi", TranslationRouter.inferProbableSourceLanguage("नमस्ते दुनिया", "en"))
        assertEquals("en", TranslationRouter.inferProbableSourceLanguage("Hello world", "hi"))
    }

    @Test
    fun modelVerifierComputesExactSha256() {
        val tmp = File.createTempFile("linguaflow-sha", ".bin")
        try {
            tmp.writeText("linguaflow-test")
            val sha = ModelVerifier.computeSha256(tmp)
            assertEquals(64, sha.length)
            assertTrue(ModelVerifier.verifySha256(tmp, sha))
            assertFalse(ModelVerifier.verifySha256(tmp, "0".repeat(64)))
        } finally {
            tmp.delete()
        }
    }
}
