package com.linguaflow.app.services

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class TranslationForegroundService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannel()
        val title = intent?.getStringExtra(EXTRA_TITLE) ?: "LINGUAFLOW Local Processing"
        val detail = intent?.getStringExtra(EXTRA_DETAIL) ?: "Running on-device speech & translation"
        val progress = intent?.getIntExtra(EXTRA_PROGRESS, 0) ?: 0
        val isMic = intent?.getBooleanExtra(EXTRA_IS_MIC, false) ?: false

        val notification = buildNotification(title, detail, progress)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val fgsType = if (isMic) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(NOTIFICATION_ID, notification, fgsType)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        return START_NOT_STICKY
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
        private const val CHANNEL_ID = "linguaflow_processing"
        private const val NOTIFICATION_ID = 4202
        const val EXTRA_TITLE = "title"
        const val EXTRA_DETAIL = "detail"
        const val EXTRA_PROGRESS = "progress"
        const val EXTRA_IS_MIC = "is_mic"

        fun updateStatus(context: Context, title: String, detail: String, progress: Int, isMic: Boolean = false) {
            val intent = Intent(context, TranslationForegroundService::class.java).apply {
                putExtra(EXTRA_TITLE, title)
                putExtra(EXTRA_DETAIL, detail)
                putExtra(EXTRA_PROGRESS, progress)
                putExtra(EXTRA_IS_MIC, isMic)
            }
            context.startForegroundService(intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, TranslationForegroundService::class.java))
        }
    }
}
