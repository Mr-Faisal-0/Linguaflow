package com.linguaflow.app.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.linguaflow.app.core.ModelVerifier
import com.linguaflow.app.domain.JobStatus
import com.linguaflow.app.domain.SubtitleCodec
import com.linguaflow.app.domain.SubtitleFormat
import com.linguaflow.app.domain.TranslationRouter
import com.linguaflow.app.features.MainViewModel
import com.linguaflow.app.ui.components.LanguageSelector
import com.linguaflow.app.ui.components.Media3SubtitlePlayer
import com.linguaflow.app.ui.components.StatusPill
import com.linguaflow.app.ui.components.StudioCard
import com.linguaflow.app.ui.theme.AmberWarn
import com.linguaflow.app.ui.theme.CoralDanger
import com.linguaflow.app.ui.theme.SageSuccess

@Composable
fun DashboardScreen(
    vm: MainViewModel,
    onNavigate: (String) -> Unit
) {
    val jobs by vm.jobs.collectAsStateWithLifecycle()
    val installed by vm.installedModels.collectAsStateWithLifecycle()
    val hardware by vm.hardware.collectAsStateWithLifecycle()
    val prefs by vm.preferences.collectAsStateWithLifecycle()

    val readyCount = installed.count { it.state == "INSTALLED" }
    val installedBytes = installed.filter { it.state == "INSTALLED" }.sumOf { it.downloadedBytes }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("LINGUAFLOW Studio", fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(
                "Your Media. Your Language. Your Device.",
                fontSize = 13.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        item {
            StudioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    StatusPill(
                        if (prefs.strictOfflineMode) "Strict Offline Active" else "Local-First Device AI",
                        SageSuccess
                    )
                    StatusPill("Profile: ${prefs.qualityProfile.name}")
                }
                Text(
                    "Models: $readyCount installed (${ModelVerifier.formatBytes(installedBytes)}) · Free storage: ${ModelVerifier.formatBytes(hardware.freeStorageBytes)}",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { onNavigate("studio") }, modifier = Modifier.weight(1f)) {
                        Text("Studio")
                    }
                    OutlinedButton(onClick = { onNavigate("live") }, modifier = Modifier.weight(1f)) {
                        Text("Live Translate")
                    }
                    OutlinedButton(onClick = { onNavigate("models") }, modifier = Modifier.weight(1f)) {
                        Text("Models")
                    }
                }
            }
        }

        item {
            Text("Recent Local Projects (${jobs.size})", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        }

        if (jobs.isEmpty()) {
            item {
                StudioCard {
                    Text("No translation projects yet. Import a video or audio file in Studio.")
                }
            }
        } else {
            items(jobs.take(5), key = { it.id }) { job ->
                StudioCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(job.title, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        StatusPill(
                            job.status.name,
                            if (job.status == JobStatus.COMPLETED) SageSuccess else MaterialTheme.colorScheme.primary
                        )
                    }
                    Text(
                        "${job.sourceLanguage.uppercase()} -> ${job.targetLanguage.uppercase()} · ${job.cues.size} cues",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            vm.selectJob(job.id)
                            onNavigate("subtitles")
                        }) {
                            Text("Edit Subtitles")
                        }
                        OutlinedButton(onClick = {
                            vm.selectJob(job.id)
                            onNavigate("studio")
                        }) {
                            Text("Open Studio")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun StudioScreen(vm: MainViewModel, onNavigate: (String) -> Unit) {
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    val mediaUri by vm.selectedMediaUri.collectAsStateWithLifecycle()
    val mediaMeta by vm.selectedMediaMeta.collectAsStateWithLifecycle()
    val activeJob by vm.activeJob.collectAsStateWithLifecycle()
    val installed by vm.installedModels.collectAsStateWithLifecycle()

    var sourceLang by remember(prefs.defaultSourceLanguage) { mutableStateOf(prefs.defaultSourceLanguage) }
    var targetLang by remember(prefs.defaultTargetLanguage) { mutableStateOf(prefs.defaultTargetLanguage) }

    val installedIds = installed.filter { it.state == "INSTALLED" }.map { it.modelId }.toSet()
    val route = remember(sourceLang, targetLang, prefs, installedIds) {
        TranslationRouter.selectRoute(
            sourceLanguage = sourceLang,
            targetLanguage = targetLang,
            profile = prefs.qualityProfile,
            languages = vm.languages,
            catalog = vm.catalog,
            installedIds = installedIds,
            allowNonCommercial = prefs.allowNonCommercialModels,
            strictOfflineMode = prefs.strictOfflineMode
        )
    }

    val mediaPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) vm.onMediaPicked(uri)
    }

    val exportSrtLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/x-subrip")
    ) { uri ->
        if (uri != null) vm.exportActiveJobSubtitles(uri, SubtitleFormat.SRT, prefs.dualSubtitles)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Translation Studio", fontSize = 20.sp, fontWeight = FontWeight.Bold)
        }

        item {
            Media3SubtitlePlayer(
                mediaUri = mediaUri,
                cues = activeJob?.cues ?: emptyList(),
                fontSizeSp = prefs.subtitleFontSizeSp,
                dualSubtitles = prefs.dualSubtitles,
                offsetMs = prefs.subtitleOffsetMs
            )
        }

        item {
            StudioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = { mediaPicker.launch(arrayOf("video/*", "audio/*")) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (mediaMeta == null) "Pick Media File" else "Change Media")
                    }
                    if (activeJob?.cues?.isNotEmpty() == true) {
                        OutlinedButton(
                            onClick = { exportSrtLauncher.launch("${activeJob?.title ?: "subtitles"}.srt") }
                        ) {
                            Text("Export SRT")
                        }
                    }
                }

                mediaMeta?.let { meta ->
                    Text(
                        "${meta.fileName} · ${ModelVerifier.formatBytes(meta.sizeBytes)} · ${SubtitleCodec.formatSrtTime(meta.durationMs).substringBefore(',')}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LanguageSelector(
                        label = "Source",
                        selectedCode = sourceLang,
                        languages = vm.languages,
                        includeAuto = true,
                        onSelected = { sourceLang = it },
                        modifier = Modifier.weight(1f)
                    )
                    LanguageSelector(
                        label = "Target",
                        selectedCode = targetLang,
                        languages = vm.languages,
                        onSelected = { targetLang = it },
                        modifier = Modifier.weight(1f)
                    )
                }

                Text(
                    route.blockedReason ?: route.explanation,
                    fontSize = 12.sp,
                    color = if (route.blockedReason != null) CoralDanger else MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (route.missingModels.isNotEmpty() && !prefs.strictOfflineMode) {
                    OutlinedButton(onClick = {
                        route.missingModels.forEach { vm.downloadModel(it) }
                        onNavigate("models")
                    }) {
                        Text("Download Required Models (${route.missingModels.size})")
                    }
                }

                val isRunning = activeJob?.status == JobStatus.RUNNING
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        enabled = !isRunning && mediaUri != null && route.blockedReason == null,
                        onClick = { vm.startTranslationPipeline(sourceLang, targetLang) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (isRunning) "Processing (${activeJob?.progress ?: 0}%)" else "Run Local Translation")
                    }
                    if (isRunning) {
                        OutlinedButton(onClick = { vm.cancelActiveJob() }) {
                            Text("Cancel")
                        }
                    }
                }

                if (activeJob != null && (activeJob!!.status == JobStatus.RUNNING || activeJob!!.progress in 1..99)) {
                    LinearProgressIndicator(
                        progress = { activeJob!!.progress / 100f },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        val cues = activeJob?.cues ?: emptyList()
        if (cues.isNotEmpty()) {
            item {
                Text("Subtitles (${cues.size})", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
            items(cues, key = { it.id }) { cue ->
                StudioCard {
                    Text(
                        "#${cue.index} · ${SubtitleCodec.formatSrtTime(cue.startMs)} -> ${SubtitleCodec.formatSrtTime(cue.endMs)}",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(cue.translatedText, fontWeight = FontWeight.Medium)
                    if (cue.sourceText.isNotBlank() && cue.sourceText != cue.translatedText) {
                        Text(cue.sourceText, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
fun LiveTranslateScreen(vm: MainViewModel) {
    val context = LocalContext.current
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    val cues by vm.liveCues.collectAsStateWithLifecycle()
    val running by vm.liveRunning.collectAsStateWithLifecycle()
    val paused by vm.livePaused.collectAsStateWithLifecycle()
    val level by vm.liveLevel.collectAsStateWithLifecycle()
    val statusText by vm.liveStatusText.collectAsStateWithLifecycle()

    var sourceLang by remember(prefs.defaultSourceLanguage) { mutableStateOf(prefs.defaultSourceLanguage) }
    var targetLang by remember(prefs.defaultTargetLanguage) { mutableStateOf(prefs.defaultTargetLanguage) }

    val micPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.startLiveMicTranslation(sourceLang, targetLang)
    }

    val mediaProjMgr = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    val projLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { res ->
        if (res.resultCode == Activity.RESULT_OK && res.data != null) {
            val proj = mediaProjMgr.getMediaProjection(res.resultCode, res.data!!)
            vm.startLivePlaybackCapture(proj, sourceLang, targetLang)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Live Translate", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text(
                "On-device microphone & permitted Android 10+ playback audio translation.",
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        item {
            StudioCard {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LanguageSelector("Spoken", sourceLang, vm.languages, includeAuto = true, onSelected = { sourceLang = it }, modifier = Modifier.weight(1f))
                    LanguageSelector("Target", targetLang, vm.languages, onSelected = { targetLang = it }, modifier = Modifier.weight(1f))
                }
                Text("Input Level · $statusText", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                LinearProgressIndicator(progress = { level }, modifier = Modifier.fillMaxWidth())

                if (!running) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                    vm.startLiveMicTranslation(sourceLang, targetLang)
                                } else {
                                    micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Start Mic")
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            OutlinedButton(
                                onClick = { projLauncher.launch(mediaProjMgr.createScreenCaptureIntent()) },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Playback Capture")
                            }
                        }
                    }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { vm.toggleLivePause() }, modifier = Modifier.weight(1f)) {
                            Text(if (paused) "Resume" else "Pause")
                        }
                        Button(
                            onClick = { vm.stopLiveTranslation() },
                            colors = ButtonDefaults.buttonColors(containerColor = CoralDanger),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Stop")
                        }
                    }
                }
                if (cues.isNotEmpty()) {
                    OutlinedButton(onClick = { vm.saveLiveSessionToHistory(sourceLang, targetLang) }) {
                        Text("Save Session to History (${cues.size})")
                    }
                }
            }
        }

        items(cues, key = { it.id }) { cue ->
            StudioCard {
                Text("#${cue.index}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                Text(cue.translatedText, fontWeight = FontWeight.Medium)
                if (cue.sourceText.isNotBlank()) {
                    Text(cue.sourceText, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
fun SubtitleEditorScreen(vm: MainViewModel) {
    val activeJob by vm.activeJob.collectAsStateWithLifecycle()
    val prefs by vm.preferences.collectAsStateWithLifecycle()

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri -> if (uri != null) vm.importSubtitlesFromUri(uri) }

    val exportSrt = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/x-subrip")
    ) { uri -> if (uri != null) vm.exportActiveJobSubtitles(uri, SubtitleFormat.SRT, prefs.dualSubtitles) }

    val exportVtt = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/vtt")
    ) { uri -> if (uri != null) vm.exportActiveJobSubtitles(uri, SubtitleFormat.VTT, prefs.dualSubtitles) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Subtitle Editor", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                OutlinedButton(onClick = { importLauncher.launch(arrayOf("*/*")) }) { Text("Import SRT/VTT") }
                if (activeJob?.cues?.isNotEmpty() == true) {
                    Button(onClick = { exportSrt.launch("${activeJob?.title ?: "sub"}.srt") }) { Text("Export SRT") }
                    OutlinedButton(onClick = { exportVtt.launch("${activeJob?.title ?: "sub"}.vtt") }) { Text("VTT") }
                }
            }
            if (activeJob != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                    OutlinedButton(onClick = { vm.shiftActiveJobOffset(-500) }) { Text("-500ms") }
                    OutlinedButton(onClick = { vm.shiftActiveJobOffset(500) }) { Text("+500ms") }
                }
            }
        }

        val cues = activeJob?.cues ?: emptyList()
        if (cues.isEmpty()) {
            item {
                StudioCard { Text("No subtitle cues loaded. Import an SRT/VTT file or process media in Studio.") }
            }
        } else {
            items(cues, key = { it.id }) { cue ->
                var text by remember(cue.id, cue.translatedText) { mutableStateOf(cue.translatedText) }
                val diag = SubtitleCodec.analyzeCue(cue)
                StudioCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            "#${cue.index} · ${SubtitleCodec.formatSrtTime(cue.startMs)} -> ${SubtitleCodec.formatSrtTime(cue.endMs)}",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        StatusPill(
                            String.format("%.1f CPS", diag.charsPerSecond),
                            if (diag.warnings.isNotEmpty()) AmberWarn else SageSuccess
                        )
                    }
                    if (cue.sourceText.isNotBlank()) {
                        Text(
                            "Source: ${cue.sourceText}",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    OutlinedTextField(
                        value = text,
                        onValueChange = {
                            text = it
                            vm.updateCueText(cue.id, it)
                        },
                        label = { Text("Translated Text") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}
