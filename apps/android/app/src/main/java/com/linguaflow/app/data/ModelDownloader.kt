package com.linguaflow.app.data

import android.content.Context
import com.linguaflow.app.core.ModelVerifier
import com.linguaflow.app.domain.ModelCatalogEntry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class ModelDownloader(private val context: Context) {

    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    suspend fun downloadAndVerifyModel(
        model: ModelCatalogEntry,
        onProgress: (downloadedBytes: Long, totalBytes: Long) -> Unit,
        isCancelled: () -> Boolean
    ): Result<File> = withContext(Dispatchers.IO) {
        val targetDir = File(File(context.filesDir, "models"), model.id).apply { mkdirs() }
        val totalBytes = model.files.sumOf { it.sizeBytes }.coerceAtLeast(model.requiredStorageBytes)
        var cumulativeBytes = 0L

        try {
            // Download metadata/tokenizer files needed for offline ONNX inference
            if (model.task == "asr" || model.task == "translation") {
                for (metaName in listOf("config.json", "tokenizer.json")) {
                    val metaFile = File(targetDir, metaName)
                    if (!metaFile.exists()) {
                        val req = Request.Builder()
                            .url("https://huggingface.co/${model.repoId}/resolve/main/$metaName")
                            .build()
                        client.newCall(req).execute().use { res ->
                            if (res.isSuccessful) {
                                res.body?.byteStream()?.use { input ->
                                    FileOutputStream(metaFile).use { output -> input.copyTo(output) }
                                }
                            }
                        }
                    }
                }
            }

            for (artifact in model.files) {
                if (isCancelled()) return@withContext Result.failure(IllegalStateException("Download cancelled"))
                val safeName = artifact.relativePath.replace('/', '_')
                val finalFile = File(targetDir, safeName)
                val partFile = File(targetDir, "$safeName.part")

                if (finalFile.exists() && ModelVerifier.verifySha256(finalFile, artifact.sha256)) {
                    cumulativeBytes += finalFile.length()
                    onProgress(cumulativeBytes, totalBytes)
                    continue
                }

                val existingPartBytes = if (partFile.exists()) partFile.length() else 0L
                val reqBuilder = Request.Builder().url(artifact.url)
                if (existingPartBytes in 1 until artifact.sizeBytes) {
                    reqBuilder.addHeader("Range", "bytes=$existingPartBytes-")
                }

                client.newCall(reqBuilder.build()).execute().use { response ->
                    if (!response.isSuccessful && response.code != 206) {
                        throw IllegalStateException("HTTP ${response.code} downloading ${artifact.relativePath}")
                    }
                    val appendMode = response.code == 206 && existingPartBytes > 0L
                    val baseOffset = if (appendMode) existingPartBytes else 0L
                    var writtenForFile = baseOffset

                    val body = response.body ?: throw IllegalStateException("Empty response body")
                    body.byteStream().use { input ->
                        FileOutputStream(partFile, appendMode).use { output ->
                            val buf = ByteArray(64 * 1024)
                            var lastReport = System.currentTimeMillis()
                            while (true) {
                                if (isCancelled()) throw IllegalStateException("Download paused/cancelled")
                                val read = input.read(buf)
                                if (read <= 0) break
                                output.write(buf, 0, read)
                                writtenForFile += read
                                val now = System.currentTimeMillis()
                                if (now - lastReport >= 150) {
                                    onProgress(cumulativeBytes + writtenForFile, totalBytes)
                                    lastReport = now
                                }
                            }
                        }
                    }

                    if (!ModelVerifier.verifySha256(partFile, artifact.sha256)) {
                        partFile.delete()
                        throw SecurityException("SHA-256 checksum mismatch for ${artifact.relativePath}")
                    }
                    if (!partFile.renameTo(finalFile)) {
                        partFile.copyTo(finalFile, overwrite = true)
                        partFile.delete()
                    }
                    cumulativeBytes += finalFile.length()
                    onProgress(cumulativeBytes, totalBytes)
                }
            }
            Result.success(targetDir)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    fun deleteModelFiles(modelId: String) {
        val dir = File(File(context.filesDir, "models"), modelId)
        if (dir.exists()) dir.deleteRecursively()
    }
}
