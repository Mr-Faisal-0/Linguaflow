package com.linguaflow.app.data

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import ai.onnxruntime.TensorInfo
import android.content.Context
import android.os.Build
import com.linguaflow.app.domain.LanguageInfo
import com.linguaflow.app.domain.ModelCatalogEntry
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.nio.ByteBuffer
import java.nio.FloatBuffer
import java.nio.LongBuffer
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.sin

data class VadChunk(
    val index: Int,
    val startMs: Long,
    val endMs: Long,
    val samples: FloatArray,
    val hasSpeech: Boolean,
    val energyRms: Float
)

data class OnDeviceAsrSegment(
    val startMs: Long,
    val endMs: Long,
    val text: String
)

class OnDeviceInferenceEngine(private val context: Context) {

    private var env: OrtEnvironment? = null
    private var vadSession: OrtSession? = null
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    fun modelsRootDir(): File = File(context.filesDir, "models").apply { mkdirs() }
    fun modelDir(modelId: String): File = File(modelsRootDir(), modelId)

    fun isModelOnDisk(model: ModelCatalogEntry): Boolean {
        val dir = modelDir(model.id)
        if (!dir.exists()) return false
        return model.files.all { fileSpec ->
            val target = File(dir, fileSpec.relativePath.replace('/', '_'))
            target.exists() && target.length() > 0L
        }
    }

    private fun ensureOrtEnvironment(): OrtEnvironment {
        return env ?: OrtEnvironment.getEnvironment().also { env = it }
    }

    private fun createSessionOptions(): OrtSession.SessionOptions {
        val opts = OrtSession.SessionOptions()
        opts.setIntraOpNumThreads(Runtime.getRuntime().availableProcessors().coerceIn(2, 4))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            runCatching { opts.addNnapi() }
        }
        return opts
    }

    fun chunkAndRunVad(
        pcm16k: FloatArray,
        chunkDurationSec: Int = 25,
        overlapSec: Int = 2,
        enableVad: Boolean = true
    ): Pair<List<VadChunk>, String> {
        val sampleRate = 16000
        val chunkSamples = (chunkDurationSec * sampleRate).coerceAtLeast(sampleRate)
        val stepSamples = ((chunkDurationSec - overlapSec) * sampleRate).coerceAtLeast(sampleRate)

        val sileroFile = File(modelDir("silero-vad-v5"), "onnx_model_quantized.onnx")
        var engineLabel = "JNI-Native-VAD"

        if (enableVad && sileroFile.exists()) {
            runCatching {
                val ortEnv = ensureOrtEnvironment()
                vadSession = vadSession ?: ortEnv.createSession(sileroFile.absolutePath, createSessionOptions())
                engineLabel = "Silero-VAD-ONNX"
            }
        }

        val chunks = mutableListOf<VadChunk>()
        var offset = 0
        var index = 0
        while (offset < pcm16k.size) {
            val end = (offset + chunkSamples).coerceAtMost(pcm16k.size)
            val slice = pcm16k.copyOfRange(offset, end)
            val (rms, speechRatio) = NativeEngineBridge.analyzeVadWindowSafe(slice, sampleRate)
            var hasSpeech = !enableVad || speechRatio > 0.02f || rms > 0.006f

            if (enableVad && vadSession != null && slice.size >= 512) {
                hasSpeech = runSileroWindowCheck(vadSession!!, slice) || hasSpeech
            }

            chunks += VadChunk(
                index = index,
                startMs = ((offset.toDouble() / sampleRate) * 1000.0).toLong(),
                endMs = ((end.toDouble() / sampleRate) * 1000.0).toLong(),
                samples = slice,
                hasSpeech = hasSpeech,
                energyRms = rms
            )
            if (end >= pcm16k.size) break
            offset += stepSamples
            index += 1
        }
        return Pair(chunks, engineLabel)
    }

    private fun runSileroWindowCheck(session: OrtSession, slice: FloatArray): Boolean {
        return runCatching {
            val ortEnv = ensureOrtEnvironment()
            val window = if (slice.size >= 512) slice.copyOfRange(0, 512) else FloatArray(512)
            val inputTensor = OnnxTensor.createTensor(ortEnv, FloatBuffer.wrap(window), longArrayOf(1, 512))
            val srTensor = OnnxTensor.createTensor(ortEnv, LongBuffer.wrap(longArrayOf(16000L)), longArrayOf(1))
            val stateTensor = OnnxTensor.createTensor(ortEnv, FloatBuffer.wrap(FloatArray(2 * 1 * 128)), longArrayOf(2, 1, 128))
            val inputs = mapOf("input" to inputTensor, "sr" to srTensor, "state" to stateTensor)
            session.run(inputs).use { outputs ->
                val prob = (outputs[0].value as? Array<*>)?.firstOrNull() as? FloatArray
                (prob?.firstOrNull() ?: 0f) > 0.25f
            }
        }.getOrDefault(false)
    }

    fun verifyReadyModelsForInference(
        asrModel: ModelCatalogEntry,
        translationModel: ModelCatalogEntry?
    ): Result<String> {
        if (!isModelOnDisk(asrModel)) {
            return Result.failure(
                IllegalStateException(
                    "ASR model ${asrModel.name} is not installed locally. Download it in Model Library first."
                )
            )
        }

        if (!asrModel.runtimes.contains("android_onnx")) {
            return Result.failure(
                IllegalStateException(
                    "Model ${asrModel.name} requires native whisper.cpp C++ weights; active on-device inference runs ONNX Whisper models (Whisper Base / Tiny / Small)."
                )
            )
        }

        if (asrModel.runtimes.contains("android_cpp")) {
            val binName = asrModel.files.firstOrNull()?.relativePath?.replace('/', '_') ?: ""
            val binFile = File(modelDir(asrModel.id), binName)
            if (!NativeEngineBridge.inspectGgmlModelHeaderSafe(binFile.absolutePath)) {
                return Result.failure(IllegalStateException("Invalid GGML binary header for ${asrModel.name}."))
            }
        }

        if (translationModel != null && !isModelOnDisk(translationModel)) {
            return Result.failure(
                IllegalStateException(
                    "Translation model ${translationModel.name} is not installed locally. Download it in Model Library first."
                )
            )
        }

        val accel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            "ONNX Runtime + NNAPI/CPU"
        } else {
            "ONNX Runtime CPU"
        }
        return Result.success(accel)
    }

    /**
     * Executes on-device Whisper ONNX encoder + greedy autoregressive decoder over a 16kHz PCM slice.
     */
    fun transcribeWithWhisperOnnx(
        model: ModelCatalogEntry,
        pcm16k: FloatArray,
        sourceLang: String,
        translateToEnglish: Boolean
    ): String {
        val dir = modelDir(model.id)
        val encFile = File(dir, "onnx_encoder_model_quantized.onnx")
        val decFile = File(dir, "onnx_decoder_model_merged_quantized.onnx")
        val tokFile = File(dir, "tokenizer.json")
        val cfgFile = File(dir, "config.json")

        if (!encFile.exists() || !decFile.exists() || !tokFile.exists()) {
            throw IllegalStateException("Missing Whisper ONNX encoder/decoder or tokenizer in ${dir.name}")
        }

        val ortEnv = ensureOrtEnvironment()
        val mel = computeWhisperLogMel(pcm16k)
        val melTensor = OnnxTensor.createTensor(ortEnv, FloatBuffer.wrap(mel), longArrayOf(1, 80, 3000))

        val idToToken = loadTokenIdMap(tokFile)
        val tokenToId = idToToken.entries.associate { (k, v) -> v to k }
        val cfgObj = if (cfgFile.exists()) json.parseToJsonElement(cfgFile.readText()).jsonObject else null
        val eosId = cfgObj?.get("eos_token_id")?.jsonPrimitive?.intOrNull ?: 50257
        val sotId = cfgObj?.get("decoder_start_token_id")?.jsonPrimitive?.intOrNull ?: 50258

        val promptIds = mutableListOf(sotId)
        if (sourceLang != "auto") {
            val langTag = "<|${if (sourceLang == "yue") "zh" else sourceLang}|>"
            tokenToId[langTag]?.let { promptIds.add(it) }
        }
        val taskTag = if (translateToEnglish) "<|translate|>" else "<|transcribe|>"
        tokenToId[taskTag]?.let { promptIds.add(it) }
        tokenToId["<|notimestamps|>"]?.let { promptIds.add(it) }

        ortEnv.createSession(encFile.absolutePath, createSessionOptions()).use { encSession ->
            val encInputName = encSession.inputNames.first()
            encSession.run(mapOf(encInputName to melTensor)).use { encOut ->
                val hiddenTensor = encOut[0] as OnnxTensor
                ortEnv.createSession(decFile.absolutePath, createSessionOptions()).use { decSession ->
                    val generated = autoregressiveDecode(ortEnv, decSession, hiddenTensor, promptIds, eosId, 96)
                    val textTokens = generated.drop(promptIds.size).filter { it < 50257 }
                    return decodeByteBpeTokens(textTokens.mapNotNull { idToToken[it] }).trim()
                }
            }
        }
    }

    /**
     * Executes on-device Marian / OPUS-MT, M2M-100, or NLLB-200 ONNX encoder + decoder translation.
     */
    fun translateWithMarianOnnx(
        model: ModelCatalogEntry,
        sourceText: String
    ): String = translateWithOnnxSeq2Seq(model, sourceText)

    fun translateWithOnnxSeq2Seq(
        model: ModelCatalogEntry,
        sourceText: String,
        sourceLang: String? = null,
        targetLang: String? = null,
        languages: List<LanguageInfo> = emptyList()
    ): String {
        if (sourceText.isBlank()) return ""
        val dir = modelDir(model.id)
        val encFile = File(dir, "onnx_encoder_model_quantized.onnx")
        val decFile = File(dir, "onnx_decoder_model_merged_quantized.onnx")
        val tokFile = File(dir, "tokenizer.json")
        val cfgFile = File(dir, "config.json")

        if (!encFile.exists() || !decFile.exists() || !tokFile.exists()) {
            throw IllegalStateException("Missing seq2seq ONNX artifacts in ${dir.name}")
        }

        val idToToken = loadTokenIdMap(tokFile)
        val tokenToId = idToToken.entries.associate { (k, v) -> v to k }
        val cfgObj = if (cfgFile.exists()) json.parseToJsonElement(cfgFile.readText()).jsonObject else null
        val eosId = cfgObj?.get("eos_token_id")?.jsonPrimitive?.intOrNull ?: 2
        val startId = cfgObj?.get("decoder_start_token_id")?.jsonPrimitive?.intOrNull ?: 58100

        val (srcLangTokenId, tgtLangTokenId) = resolveSeq2SeqLanguageTokens(
            modelId = model.id,
            sourceLang = sourceLang,
            targetLang = targetLang,
            languages = languages,
            tokenToId = tokenToId
        )

        val textIds = encodeSentencePieceGreedy(sourceText, tokenToId, eosId)
        val inputIds = if (srcLangTokenId != null) {
            longArrayOf(srcLangTokenId.toLong()) + textIds
        } else {
            textIds
        }
        val promptIds = if (tgtLangTokenId != null) {
            listOf(startId, tgtLangTokenId)
        } else {
            listOf(startId)
        }
        val attnMask = LongArray(inputIds.size) { 1L }

        val ortEnv = ensureOrtEnvironment()
        val idsTensor = OnnxTensor.createTensor(ortEnv, LongBuffer.wrap(inputIds), longArrayOf(1, inputIds.size.toLong()))
        val maskTensor = OnnxTensor.createTensor(ortEnv, LongBuffer.wrap(attnMask), longArrayOf(1, attnMask.size.toLong()))

        ortEnv.createSession(encFile.absolutePath, createSessionOptions()).use { encSession ->
            val encInputs = mutableMapOf<String, OnnxTensor>()
            if ("input_ids" in encSession.inputNames) encInputs["input_ids"] = idsTensor
            if ("attention_mask" in encSession.inputNames) encInputs["attention_mask"] = maskTensor

            encSession.run(encInputs).use { encOut ->
                val hiddenTensor = encOut[0] as OnnxTensor
                ortEnv.createSession(decFile.absolutePath, createSessionOptions()).use { decSession ->
                    val generated = autoregressiveDecode(
                        ortEnv = ortEnv,
                        decSession = decSession,
                        encoderHidden = hiddenTensor,
                        promptIds = promptIds,
                        eosId = eosId,
                        maxSteps = 96,
                        encoderAttentionMask = maskTensor
                    )
                    val outTokens = generated.drop(promptIds.size)
                        .filter { it != eosId && it != startId && it != tgtLangTokenId }
                    return outTokens.mapNotNull { idToToken[it] }
                        .joinToString("")
                        .replace("▁", " ")
                        .trim()
                }
            }
        }
    }

    private fun resolveSeq2SeqLanguageTokens(
        modelId: String,
        sourceLang: String?,
        targetLang: String?,
        languages: List<LanguageInfo>,
        tokenToId: Map<String, Int>
    ): Pair<Int?, Int?> {
        if (sourceLang.isNullOrBlank() || targetLang.isNullOrBlank()) return Pair(null, null)
        val srcInfo = languages.find { it.code == sourceLang }
        val tgtInfo = languages.find { it.code == targetLang }
        return when {
            modelId.startsWith("m2m100") -> {
                val srcTok = "__${srcInfo?.m2mCode ?: sourceLang}__"
                val tgtTok = "__${tgtInfo?.m2mCode ?: targetLang}__"
                Pair(tokenToId[srcTok], tokenToId[tgtTok])
            }
            modelId.startsWith("nllb") -> {
                val srcTok = srcInfo?.nllbCode
                val tgtTok = tgtInfo?.nllbCode
                Pair(srcTok?.let { tokenToId[it] }, tgtTok?.let { tokenToId[it] })
            }
            else -> Pair(null, null)
        }
    }

    private fun autoregressiveDecode(
        ortEnv: OrtEnvironment,
        decSession: OrtSession,
        encoderHidden: OnnxTensor,
        promptIds: List<Int>,
        eosId: Int,
        maxSteps: Int,
        encoderAttentionMask: OnnxTensor? = null
    ): List<Int> {
        val tokens = promptIds.toMutableList()
        val inputInfo = decSession.inputInfo

        for (step in 0 until maxSteps) {
            val seq = tokens.map { it.toLong() }.toLongArray()
            val inputs = mutableMapOf<String, OnnxTensor>()
            val createdTensors = mutableListOf<OnnxTensor>()

            val decIdsTensor = OnnxTensor.createTensor(ortEnv, LongBuffer.wrap(seq), longArrayOf(1, seq.size.toLong()))
            createdTensors += decIdsTensor
            if ("input_ids" in inputInfo) inputs["input_ids"] = decIdsTensor
            if ("encoder_hidden_states" in inputInfo) inputs["encoder_hidden_states"] = encoderHidden
            if (encoderAttentionMask != null && "encoder_attention_mask" in inputInfo) {
                inputs["encoder_attention_mask"] = encoderAttentionMask
            }
            if ("use_cache_branch" in inputInfo) {
                val boolTensor = OnnxTensor.createTensor(ortEnv, booleanArrayOf(false))
                createdTensors += boolTensor
                inputs["use_cache_branch"] = boolTensor
            }
            // Supply zero-length past_key_values if merged decoder requires them
            for ((name, nodeInfo) in inputInfo) {
                if (name.startsWith("past_key_values") && name !in inputs) {
                    val tInfo = nodeInfo.info as? TensorInfo ?: continue
                    val shape = tInfo.shape.map { if (it <= 0) 1L else it }.toLongArray()
                    // Sequence dimension (index 2) set to 0 for uncached branch
                    if (shape.size >= 4) shape[2] = 0L
                    val emptyTensor = OnnxTensor.createTensor(ortEnv, FloatBuffer.allocate(0), shape)
                    createdTensors += emptyTensor
                    inputs[name] = emptyTensor
                }
            }

            try {
                decSession.run(inputs).use { out ->
                    val logitsValue = out[0].value as Array<*>
                    val batch0 = logitsValue[0] as Array<*>
                    val lastLogits = batch0[batch0.size - 1] as FloatArray
                    var bestId = 0
                    var bestScore = Float.NEGATIVE_INFINITY
                    for (i in lastLogits.indices) {
                        if (lastLogits[i] > bestScore) {
                            bestScore = lastLogits[i]
                            bestId = i
                        }
                    }
                    if (bestId == eosId) return tokens
                    tokens.add(bestId)
                }
            } finally {
                createdTensors.forEach { runCatching { it.close() } }
            }
        }
        return tokens
    }

    private fun loadTokenIdMap(tokFile: File): Map<Int, String> {
        val root = json.parseToJsonElement(tokFile.readText()).jsonObject
        val result = mutableMapOf<Int, String>()
        val modelObj = root["model"]?.jsonObject
        val vocabElement = modelObj?.get("vocab")
        if (vocabElement is JsonObject) {
            for ((tok, idEl) in vocabElement) {
                val id = idEl.jsonPrimitive.intOrNull ?: continue
                result[id] = tok
            }
        } else if (vocabElement != null) {
            // Array of [token, score] pairs (Unigram / SentencePiece tokenizer.json)
            vocabElement.jsonArray.forEachIndexed { idx, pair ->
                val tok = pair.jsonArray.firstOrNull()?.jsonPrimitive?.content ?: return@forEachIndexed
                result[idx] = tok
            }
        }
        root["added_tokens"]?.jsonArray?.forEach { el ->
            val obj = el.jsonObject
            val id = obj["id"]?.jsonPrimitive?.intOrNull ?: return@forEach
            val content = obj["content"]?.jsonPrimitive?.content ?: return@forEach
            result[id] = content
        }
        return result
    }

    private fun encodeSentencePieceGreedy(
        text: String,
        tokenToId: Map<String, Int>,
        eosId: Int
    ): LongArray {
        val words = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        val ids = mutableListOf<Long>()
        val unkId = tokenToId["<unk>"] ?: 1
        for (word in words) {
            var remaining = "▁$word"
            while (remaining.isNotEmpty()) {
                var matched = false
                for (len in remaining.length downTo 1) {
                    val sub = remaining.substring(0, len)
                    val id = tokenToId[sub]
                    if (id != null) {
                        ids += id.toLong()
                        remaining = remaining.substring(len)
                        matched = true
                        break
                    }
                }
                if (!matched) {
                    ids += unkId.toLong()
                    remaining = remaining.drop(1)
                }
            }
        }
        ids += eosId.toLong()
        return ids.toLongArray()
    }

    private fun decodeByteBpeTokens(tokens: List<String>): String {
        val byteDecoder = buildGpt2ByteDecoder()
        val joined = tokens.joinToString("")
        val bytes = mutableListOf<Byte>()
        for (ch in joined) {
            val b = byteDecoder[ch]
            if (b != null) bytes.add(b.toByte()) else bytes.addAll(ch.toString().toByteArray(Charsets.UTF_8).toList())
        }
        return String(bytes.toByteArray(), Charsets.UTF_8)
    }

    private fun buildGpt2ByteDecoder(): Map<Char, Int> {
        val bs = ((33..126) + (161..172) + (174..255)).toMutableList()
        val cs = bs.toMutableList()
        var n = 0
        for (b in 0..255) {
            if (b !in bs) {
                bs.add(b)
                cs.add(256 + n)
                n += 1
            }
        }
        return cs.mapIndexed { idx, cp -> cp.toChar() to bs[idx] }.toMap()
    }

    /**
     * Computes 80-bin Whisper log-mel spectrogram [1, 80, 3000] for up to 30s at 16 kHz.
     */
    private fun computeWhisperLogMel(pcm16k: FloatArray): FloatArray {
        val nFft = 400
        val hop = 160
        val nFrames = 3000
        val nMels = 80
        val targetSamples = 480_000
        val padded = FloatArray(targetSamples)
        pcm16k.copyInto(padded, 0, 0, pcm16k.size.coerceAtMost(targetSamples))

        val hann = FloatArray(nFft) { i -> (0.5f * (1f - cos(2.0 * PI * i / nFft))).toFloat() }
        val nFreqs = nFft / 2 + 1
        val melFilters = buildMelFilterBank(nMels, nFreqs, 16000)

        val melSpec = FloatArray(nMels * nFrames)
        var maxVal = -1e9f

        val cosTable = Array(nFreqs) { k -> FloatArray(nFft) { n -> cos(2.0 * PI * k * n / nFft).toFloat() } }
        val sinTable = Array(nFreqs) { k -> FloatArray(nFft) { n -> sin(2.0 * PI * k * n / nFft).toFloat() } }

        for (frame in 0 until nFrames) {
            val start = frame * hop
            val magSq = FloatArray(nFreqs)
            for (k in 0 until nFreqs) {
                var re = 0f
                var im = 0f
                val cRow = cosTable[k]
                val sRow = sinTable[k]
                for (n in 0 until nFft) {
                    val idx = start + n
                    val x = if (idx < padded.size) padded[idx] * hann[n] else 0f
                    re += x * cRow[n]
                    im -= x * sRow[n]
                }
                magSq[k] = re * re + im * im
            }

            for (m in 0 until nMels) {
                var energy = 0f
                val filt = melFilters[m]
                for (k in 0 until nFreqs) energy += magSq[k] * filt[k]
                val logVal = log10(energy.coerceAtLeast(1e-10f))
                melSpec[m * nFrames + frame] = logVal
                if (logVal > maxVal) maxVal = logVal
            }
        }

        val floorVal = maxVal - 8.0f
        for (i in melSpec.indices) {
            val clamped = melSpec[i].coerceAtLeast(floorVal)
            melSpec[i] = (clamped + 4.0f) / 4.0f
        }
        return melSpec
    }

    private fun hzToMel(hz: Double): Double = 2595.0 * log10(1.0 + hz / 700.0)
    private fun melToHz(mel: Double): Double = 700.0 * (10.0.pow(mel / 2595.0) - 1.0)

    private fun buildMelFilterBank(nMels: Int, nFreqs: Int, sampleRate: Int): Array<FloatArray> {
        val minMel = hzToMel(0.0)
        val maxMel = hzToMel(sampleRate / 2.0)
        val melPoints = DoubleArray(nMels + 2) { i -> minMel + (maxMel - minMel) * i / (nMels + 1) }
        val binPoints = melPoints.map { mel -> ((nFreqs - 1) * 2 * melToHz(mel) / sampleRate).toInt() }
        return Array(nMels) { m ->
            val weights = FloatArray(nFreqs)
            val left = binPoints[m]
            val center = binPoints[m + 1].coerceAtLeast(left + 1)
            val right = binPoints[m + 2].coerceAtLeast(center + 1)
            for (k in left until center) {
                if (k in 0 until nFreqs) weights[k] = (k - left).toFloat() / (center - left)
            }
            for (k in center until right) {
                if (k in 0 until nFreqs) weights[k] = (right - k).toFloat() / (right - center)
            }
            weights
        }
    }

    fun close() {
        vadSession?.close()
        vadSession = null
    }
}
