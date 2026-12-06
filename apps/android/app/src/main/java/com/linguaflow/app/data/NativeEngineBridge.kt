package com.linguaflow.app.data

object NativeEngineBridge {

    private var libraryLoaded = false

    init {
        try {
            System.loadLibrary("linguaflow_native")
            libraryLoaded = true
        } catch (_: UnsatisfiedLinkError) {
            libraryLoaded = false
        }
    }

    fun getEngineCapabilitiesSafe(): String {
        return if (libraryLoaded) {
            nativeGetEngineCapabilities()
        } else {
            "jvm-fallback"
        }
    }

    fun normalizePcm16ToFloat32Safe(pcm16: ShortArray): FloatArray {
        val out = FloatArray(pcm16.size)
        if (libraryLoaded) {
            nativeNormalizePcm16ToFloat32(pcm16, out)
        } else {
            var sum = 0.0
            for (i in pcm16.indices) {
                val v = pcm16[i] / 32768.0f
                out[i] = v
                sum += v
            }
            val mean = (sum / pcm16.size.coerceAtLeast(1)).toFloat()
            for (i in out.indices) out[i] -= mean
        }
        return out
    }

    fun analyzeVadWindowSafe(samples: FloatArray, sampleRate: Int): Pair<Float, Float> {
        return if (libraryLoaded) {
            val stats = nativeAnalyzeVadWindow(samples, sampleRate)
            Pair(stats.getOrElse(0) { 0f }, stats.getOrElse(1) { 0f })
        } else {
            var sq = 0.0
            for (s in samples) sq += s * s
            val rms = kotlin.math.sqrt(sq / samples.size.coerceAtLeast(1)).toFloat()
            Pair(rms, if (rms > 0.008f) 0.5f else 0f)
        }
    }

    fun inspectGgmlModelHeaderSafe(path: String): Boolean {
        return if (libraryLoaded) nativeInspectGgmlModelHeader(path) else false
    }

    external fun nativeGetEngineCapabilities(): String
    external fun nativeNormalizePcm16ToFloat32(pcm16: ShortArray, outFloat32: FloatArray)
    external fun nativeAnalyzeVadWindow(samples: FloatArray, sampleRate: Int): FloatArray
    external fun nativeInspectGgmlModelHeader(modelPath: String): Boolean
}
