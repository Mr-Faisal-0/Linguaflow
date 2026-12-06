package com.linguaflow.app.core

import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.Locale
import kotlin.math.ln
import kotlin.math.pow

object ModelVerifier {

    fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(64 * 1024)
        FileInputStream(file).use { input ->
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    fun verifySha256(file: File, expectedHex: String?): Boolean {
        if (!file.exists()) return false
        if (expectedHex.isNullOrBlank()) return true
        return computeSha256(file).equals(expectedHex.trim(), ignoreCase = true)
    }

    fun formatBytes(bytes: Long): String {
        if (bytes <= 0L) return "0 B"
        val units = arrayOf("B", "KB", "MB", "GB", "TB")
        val exp = (ln(bytes.toDouble()) / ln(1024.0)).toInt().coerceIn(0, units.lastIndex)
        val value = bytes.toDouble() / 1024.0.pow(exp)
        return String.format(Locale.US, if (value >= 100 || exp == 0) "%.0f %s" else "%.1f %s", value, units[exp])
    }
}
