package com.linguaflow.app.services

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.os.Build
import com.linguaflow.app.data.NativeEngineBridge
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class LiveAudioCaptureManager {

    private var audioRecord: AudioRecord? = null
    private var captureJob: Job? = null
    @Volatile private var paused = false

    @SuppressLint("MissingPermission")
    fun startMicrophoneCapture(
        scope: CoroutineScope,
        onLevel: (Float) -> Unit,
        onWindowReady: (FloatArray) -> Unit,
        onError: (String) -> Unit
    ) {
        stop()
        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(sampleRate)

        val record = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            minBuf * 2
        )
        if (record.state != AudioRecord.STATE_INITIALIZED) {
            onError("Unable to initialize Android AudioRecord microphone.")
            return
        }
        startStreamingLoop(record, scope, onLevel, onWindowReady, onError)
    }

    /**
     * Captures permitted app playback audio on Android 10+ (API 29+) using AudioPlaybackCaptureConfiguration.
     * Respects OS and application capture policies (never bypasses DRM/protected streams).
     */
    @SuppressLint("MissingPermission")
    fun startPermittedPlaybackCapture(
        mediaProjection: MediaProjection,
        scope: CoroutineScope,
        onLevel: (Float) -> Unit,
        onWindowReady: (FloatArray) -> Unit,
        onError: (String) -> Unit
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            onError("Playback audio capture requires Android 10 (API 29) or newer.")
            return
        }
        stop()
        val sampleRate = 16000
        val config = AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
            .build()

        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(sampleRate)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build()

        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(sampleRate)

        val record = AudioRecord.Builder()
            .setAudioFormat(format)
            .setBufferSizeInBytes(minBuf * 2)
            .setAudioPlaybackCaptureConfig(config)
            .build()

        if (record.state != AudioRecord.STATE_INITIALIZED) {
            onError("AudioPlaybackCapture failed to initialize.")
            return
        }
        startStreamingLoop(record, scope, onLevel, onWindowReady, onError)
    }

    private fun startStreamingLoop(
        record: AudioRecord,
        scope: CoroutineScope,
        onLevel: (Float) -> Unit,
        onWindowReady: (FloatArray) -> Unit,
        onError: (String) -> Unit
    ) {
        audioRecord = record
        paused = false
        record.startRecording()

        captureJob = scope.launch(Dispatchers.IO) {
            val readBuf = ShortArray(2048)
            val windowTarget = 16000 * 4 // 4-second live translation window
            val ring = FloatArray(windowTarget)
            var ringPos = 0

            try {
                while (isActive) {
                    val read = record.read(readBuf, 0, readBuf.size)
                    if (read <= 0 || paused) continue

                    val floats = NativeEngineBridge.normalizePcm16ToFloat32Safe(readBuf.copyOf(read))
                    val (rms, _) = NativeEngineBridge.analyzeVadWindowSafe(floats, 16000)
                    onLevel((rms * 8f).coerceIn(0f, 1f))

                    for (sample in floats) {
                        ring[ringPos++] = sample
                        if (ringPos >= windowTarget) {
                            val slice = ring.copyOf()
                            ringPos = 0
                            val (winRms, _) = NativeEngineBridge.analyzeVadWindowSafe(slice, 16000)
                            if (winRms > 0.008f) {
                                onWindowReady(slice)
                            }
                        }
                    }
                }
            } catch (t: Throwable) {
                onError(t.message ?: "Audio capture error")
            }
        }
    }

    fun setPaused(isPaused: Boolean) {
        paused = isPaused
    }

    fun stop() {
        captureJob?.cancel()
        captureJob = null
        runCatching {
            audioRecord?.stop()
            audioRecord?.release()
        }
        audioRecord = null
    }
}
