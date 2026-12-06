package com.linguaflow.app.core

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import com.linguaflow.app.data.NativeEngineBridge
import com.linguaflow.app.domain.HardwareSnapshot
import com.linguaflow.app.domain.QualityProfile

object HardwareInspector {

    fun inspect(context: Context): HardwareSnapshot {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am.getMemoryInfo(memInfo)

        val totalRamMb = memInfo.totalMem / (1024L * 1024L)
        val availRamMb = memInfo.availMem / (1024L * 1024L)

        val stat = StatFs(context.filesDir.absolutePath)
        val freeStorage = stat.availableBlocksLong * stat.blockSizeLong

        val thermalLabel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            when (pm.currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE -> "Nominal"
                PowerManager.THERMAL_STATUS_LIGHT -> "Light"
                PowerManager.THERMAL_STATUS_MODERATE -> "Moderate"
                PowerManager.THERMAL_STATUS_SEVERE -> "Severe (Throttling advised)"
                PowerManager.THERMAL_STATUS_CRITICAL -> "Critical"
                else -> "Unknown"
            }
        } else {
            "API < 29 (Not exposed)"
        }

        val cores = Runtime.getRuntime().availableProcessors().coerceAtLeast(2)
        val nnapi = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1
        val recommended = when {
            totalRamMb <= 3500L || cores <= 4 -> QualityProfile.FAST
            totalRamMb >= 7500L && cores >= 8 -> QualityProfile.MAX_QUALITY
            else -> QualityProfile.BALANCED
        }

        return HardwareSnapshot(
            apiLevel = Build.VERSION.SDK_INT,
            cpuCores = cores,
            abis = Build.SUPPORTED_ABIS.toList(),
            totalRamMb = totalRamMb,
            availableRamMb = availRamMb,
            freeStorageBytes = freeStorage,
            nnapiAvailable = nnapi,
            thermalStatusLabel = thermalLabel,
            nativeBridgeSummary = NativeEngineBridge.getEngineCapabilitiesSafe(),
            onnxRuntimeVersion = "1.20.0",
            recommendedProfile = recommended
        )
    }
}
