package com.linguaflow.app.services

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.linguaflow.app.data.AppDatabase
import com.linguaflow.app.data.InstalledModelEntity
import com.linguaflow.app.data.ModelDownloader
import com.linguaflow.app.data.RegistryRepository

class ModelDownloadWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val modelId = inputData.getString(KEY_MODEL_ID) ?: return Result.failure()
        val registry = RegistryRepository(applicationContext)
        val model = registry.catalog.find { it.id == modelId } ?: return Result.failure()
        val db = AppDatabase.getInstance(applicationContext)
        val downloader = ModelDownloader(applicationContext)

        ensureChannel()
        setForeground(createForegroundInfo(model.name, 0))

        db.modelDao().upsert(
            InstalledModelEntity(
                modelId = model.id,
                version = model.version,
                state = "DOWNLOADING",
                downloadedBytes = 0L,
                totalBytes = model.requiredStorageBytes,
                sha256Verified = false,
                localDir = null,
                error = null,
                installedAt = 0L
            )
        )

        val result = downloader.downloadAndVerifyModel(
            model = model,
            onProgress = { downloaded, total ->
                val pct = ((downloaded.toDouble() / total.coerceAtLeast(1L)) * 100.0).toInt().coerceIn(0, 100)
                setProgressAsync(workDataOf(KEY_PROGRESS to pct, KEY_BYTES to downloaded))
                setForegroundAsync(createForegroundInfo(model.name, pct))
            },
            isCancelled = { isStopped }
        )

        return if (result.isSuccess) {
            val dir = result.getOrNull()
            db.modelDao().upsert(
                InstalledModelEntity(
                    modelId = model.id,
                    version = model.version,
                    state = "INSTALLED",
                    downloadedBytes = model.requiredStorageBytes,
                    totalBytes = model.requiredStorageBytes,
                    sha256Verified = true,
                    localDir = dir?.absolutePath,
                    error = null,
                    installedAt = System.currentTimeMillis()
                )
            )
            Result.success()
        } else {
            val msg = result.exceptionOrNull()?.message ?: "Download failed"
            db.modelDao().upsert(
                InstalledModelEntity(
                    modelId = model.id,
                    version = model.version,
                    state = if (isStopped) "PAUSED" else "FAILED",
                    downloadedBytes = 0L,
                    totalBytes = model.requiredStorageBytes,
                    sha256Verified = false,
                    localDir = null,
                    error = msg,
                    installedAt = 0L
                )
            )
            if (isStopped) Result.success() else Result.failure(workDataOf(KEY_ERROR to msg))
        }
    }

    private fun ensureChannel() {
        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Model Downloads",
            NotificationManager.IMPORTANCE_LOW
        )
        nm.createNotificationChannel(channel)
    }

    private fun createForegroundInfo(modelName: String, progress: Int): ForegroundInfo {
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Downloading $modelName")
            .setContentText("Verifying offline AI weights ($progress%)")
            .setProgress(100, progress, progress == 0)
            .setOngoing(true)
            .build()

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ForegroundInfo(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            ForegroundInfo(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        const val KEY_MODEL_ID = "model_id"
        const val KEY_PROGRESS = "progress"
        const val KEY_BYTES = "bytes"
        const val KEY_ERROR = "error"
        private const val CHANNEL_ID = "linguaflow_downloads"
        private const val NOTIFICATION_ID = 4201
    }
}
