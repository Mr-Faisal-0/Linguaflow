package com.linguaflow.app.services

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class TranslationForegroundService : Service() {

    enum class CaptureMode {
        DATA_SYNC,
        MICROPHONE,
        MEDIA_PROJECTION;

        companion object {
            fun fromExtra(value: String?): CaptureMode =
                entries.firstOrNull { it.name == value } ?: DATA_SYNC
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannel()
        val title = intent?.getStringExtra(EXTRA_TITLE) ?: "LINGUAFLOW Local Processing"
        val detail = intent?.getStringExtra(EXTRA_DETAIL) ?: "Running on-device speech & translation"
        val progress = intent?.getIntExtra(EXTRA_PROGRESS, 0) ?: 0
        val mode = intent?.getStringExtra(EXTRA_CAPTURE_MODE)?.let(CaptureMode::fromExtra)
            ?: if (intent?.getBooleanExtra(EXTRA_IS_MIC, false) == true) CaptureMode.MICROPHONE else CaptureMode.DATA_SYNC

        val notification = buildNotification(title, detail, progress)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val fgsType = when (mode) {
                CaptureMode.MICROPHONE -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                CaptureMode.MEDIA_PROJECTION -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                CaptureMode.DATA_SYNC -> ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(NOTIFICATION_ID, notification, fgsType)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val fgsType = when (mode) {
                CaptureMode.MEDIA_PROJECTION -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                CaptureMode.MICROPHONE, CaptureMode.DATA_SYNC -> ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(NOTIFICATION_ID, notification, fgsType)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        if (mode == CaptureMode.MEDIA_PROJECTION) {
            val req = pendingProjection
            pendingProjection = null
            if (req != null) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    req.onError("Playback audio capture requires Android 10 (API 29) or newer.")
                } else {
                    runCatching {
                        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                        val projection = mgr.getMediaProjection(req.resultCode, req.resultData)
                        activeMediaProjection?.stop()
                        activeMediaProjection = projection
                        projection
                    }.onSuccess { projection ->
                        req.onReady(projection)
                    }.onFailure { err ->
                        req.onError(err.message ?: "Unable to obtain MediaProjection after foreground promotion.")
                    }
                }
            }
        }

        return START_NOT_STICKY
    }

    override fun onDestroy() {
        runCatching { activeMediaProjection?.stop() }
        activeMediaProjection = null
        pendingProjection = null
        super.onDestroy()
    }

    private fun ensureChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(
            NotificationChannel(
                CHANNEL_ID,
                "Active AI Translation",
                NotificationManager.IMPORTANCE_LOW
            )
        )
    }

    private fun buildNotification(title: String, detail: String, progress: Int): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title)
            .setContentText(detail)
            .setOngoing(true)
            .apply {
                if (progress in 1..99) setProgress(100, progress, false)
            }
            .build()
    }

    companion object {
        private class PendingProjectionRequest(
            val resultCode: Int,
            val resultData: Intent,
            val onReady: (MediaProjection) -> Unit,
            val onError: (String) -> Unit
        )

        @Volatile
        private var pendingProjection: PendingProjectionRequest? = null

        @Volatile
        private var activeMediaProjection: MediaProjection? = null

        private const val CHANNEL_ID = "linguaflow_processing"
        private const val NOTIFICATION_ID = 4202
        const val EXTRA_TITLE = "title"
        const val EXTRA_DETAIL = "detail"
        const val EXTRA_PROGRESS = "progress"
        const val EXTRA_IS_MIC = "is_mic"
        const val EXTRA_CAPTURE_MODE = "capture_mode"

        fun updateStatus(
            context: Context,
            title: String,
            detail: String,
            progress: Int,
            isMic: Boolean = false,
            mode: CaptureMode = if (isMic) CaptureMode.MICROPHONE else CaptureMode.DATA_SYNC
        ) {
            val intent = Intent(context, TranslationForegroundService::class.java).apply {
                putExtra(EXTRA_TITLE, title)
                putExtra(EXTRA_DETAIL, detail)
                putExtra(EXTRA_PROGRESS, progress)
                putExtra(EXTRA_IS_MIC, mode == CaptureMode.MICROPHONE)
                putExtra(EXTRA_CAPTURE_MODE, mode.name)
            }
            context.startForegroundService(intent)
        }

        fun requestPlaybackProjection(
            context: Context,
            title: String,
            detail: String,
            resultCode: Int,
            resultData: Intent,
            onReady: (MediaProjection) -> Unit,
            onError: (String) -> Unit
        ) {
            pendingProjection = PendingProjectionRequest(resultCode, resultData, onReady, onError)
            updateStatus(
                context = context,
                title = title,
                detail = detail,
                progress = 0,
                isMic = false,
                mode = CaptureMode.MEDIA_PROJECTION
            )
        }

        fun stop(context: Context) {
            pendingProjection = null
            runCatching { activeMediaProjection?.stop() }
            activeMediaProjection = null
            context.stopService(Intent(context, TranslationForegroundService::class.java))
        }
    }
}
