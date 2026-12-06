package com.linguaflow.app.data

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.OpenableColumns
import com.linguaflow.app.domain.MediaMetadataInfo
import java.io.ByteArrayOutputStream
import java.nio.ByteOrder
import kotlin.math.floor

data class ExtractedAudioResult(
    val pcm16kMono: FloatArray,
    val durationMs: Long,
    val sourceSampleRate: Int,
    val sourceChannels: Int
)

object MediaAudioExtractor {

    fun inspectUri(context: Context, uri: Uri): MediaMetadataInfo {
        var fileName = "media_file"
        var sizeBytes = 0L

        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIdx >= 0) fileName = cursor.getString(nameIdx) ?: fileName
                if (sizeIdx >= 0) sizeBytes = cursor.getLong(sizeIdx)
            }
        }

        val mimeType = context.contentResolver.getType(uri) ?: "application/octet-stream"
        val retriever = MediaMetadataRetriever()
        var durationMs = 0L
        var width: Int? = null
        var height: Int? = null
        var hasVideo = false
        var hasAudio = true

        try {
            retriever.setDataSource(context, uri)
            durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            val w = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
            val h = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
            val videoFlag = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO)
            val audioFlag = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO)
            hasVideo = videoFlag == "yes" || (w != null && w > 0)
            hasAudio = audioFlag != "no"
            width = w
            height = h
        } finally {
            retriever.release()
        }

        return MediaMetadataInfo(
            fileName = fileName,
            mimeType = mimeType,
            sizeBytes = sizeBytes,
            durationMs = durationMs,
            width = width,
            height = height,
            hasVideo = hasVideo,
            hasAudio = hasAudio
        )
    }

    /**
     * Decodes any Android-supported audio track via MediaExtractor + MediaCodec
     * and normalizes it to 16 kHz mono Float32 PCM using native JNI normalization.
     */
    fun extract16kMonoPcm(
        context: Context,
        uri: Uri,
        onProgress: ((Float) -> Unit)? = null
    ): ExtractedAudioResult {
        val extractor = MediaExtractor()
        extractor.setDataSource(context, uri, null)

        var audioTrackIndex = -1
        var audioFormat: MediaFormat? = null
        for (i in 0 until extractor.trackCount) {
            val fmt = extractor.getTrackFormat(i)
            val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
            if (mime.startsWith("audio/")) {
                audioTrackIndex = i
                audioFormat = fmt
                break
            }
        }

        if (audioTrackIndex == -1 || audioFormat == null) {
            extractor.release()
            throw IllegalStateException("No audio track found in selected media file.")
        }

        extractor.selectTrack(audioTrackIndex)
        val mime = audioFormat.getString(MediaFormat.KEY_MIME)!!
        val durationUs = if (audioFormat.containsKey(MediaFormat.KEY_DURATION)) {
            audioFormat.getLong(MediaFormat.KEY_DURATION)
        } else 0L
        var sampleRate = if (audioFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
            audioFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        } else 44100
        var channels = if (audioFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
            audioFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        } else 1

        val codec = MediaCodec.createDecoderByType(mime)
        codec.configure(audioFormat, null, null, 0)
        codec.start()

        val pcmBytes = ByteArrayOutputStream()
        val info = MediaCodec.BufferInfo()
        var inputDone = false
        var outputDone = false

        try {
            while (!outputDone) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10_000)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)!!
                        val sampleSize = extractor.readSampleData(inBuf, 0)
                        if (sampleSize < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        } else {
                            val pts = extractor.sampleTime
                            codec.queueInputBuffer(inIdx, 0, sampleSize, pts, 0)
                            if (durationUs > 0L) {
                                onProgress?.invoke((pts.toFloat() / durationUs).coerceIn(0f, 1f))
                            }
                            extractor.advance()
                        }
                    }
                }

                val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                when {
                    outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        val outFmt = codec.outputFormat
                        if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                            sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        }
                        if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                            channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        }
                    }
                    outIdx >= 0 -> {
                        val outBuf = codec.getOutputBuffer(outIdx)
                        if (outBuf != null && info.size > 0) {
                            val chunk = ByteArray(info.size)
                            outBuf.position(info.offset)
                            outBuf.get(chunk)
                            pcmBytes.write(chunk)
                        }
                        codec.releaseOutputBuffer(outIdx, false)
                        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            outputDone = true
                        }
                    }
                }
            }
        } finally {
            codec.stop()
            codec.release()
            extractor.release()
        }

        val rawBytes = pcmBytes.toByteArray()
        val shortBuf = java.nio.ByteBuffer.wrap(rawBytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        val totalShorts = shortBuf.remaining()
        val rawShorts = ShortArray(totalShorts)
        shortBuf.get(rawShorts)

        // Downmix to mono ShortArray
        val frameCount = totalShorts / channels.coerceAtLeast(1)
        val monoShorts = ShortArray(frameCount)
        if (channels <= 1) {
            System.arraycopy(rawShorts, 0, monoShorts, 0, frameCount)
        } else {
            for (i in 0 until frameCount) {
                var sum = 0
                val base = i * channels
                for (ch in 0 until channels) sum += rawShorts[base + ch]
                monoShorts[i] = (sum / channels).toShort()
            }
        }

        val monoFloat = NativeEngineBridge.normalizePcm16ToFloat32Safe(monoShorts)
        val resampled16k = resampleTo16k(monoFloat, sampleRate)
        val durationMs = ((resampled16k.size / 16000.0) * 1000.0).toLong()

        return ExtractedAudioResult(
            pcm16kMono = resampled16k,
            durationMs = durationMs,
            sourceSampleRate = sampleRate,
            sourceChannels = channels
        )
    }

    private fun resampleTo16k(input: FloatArray, fromRate: Int): FloatArray {
        if (fromRate == 16000 || input.isEmpty()) return input
        val ratio = fromRate.toDouble() / 16000.0
        val outLen = (input.size / ratio).toInt().coerceAtLeast(1)
        val output = FloatArray(outLen)
        for (i in 0 until outLen) {
            val pos = i * ratio
            val idx = floor(pos).toInt()
            val frac = (pos - idx).toFloat()
            val a = input[idx.coerceIn(0, input.lastIndex)]
            val b = input[(idx + 1).coerceIn(0, input.lastIndex)]
            output[i] = a + (b - a) * frac
        }
        return output
    }
}
