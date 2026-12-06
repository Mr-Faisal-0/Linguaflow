package com.linguaflow.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.linguaflow.app.core.ModelVerifier
import com.linguaflow.app.domain.QualityProfile
import com.linguaflow.app.domain.TranslationRouter
import com.linguaflow.app.features.MainViewModel
import com.linguaflow.app.ui.components.LanguageSelector
import com.linguaflow.app.ui.components.StatusPill
import com.linguaflow.app.ui.components.StudioCard
import com.linguaflow.app.ui.theme.AmberWarn
import com.linguaflow.app.ui.theme.CoralDanger
import com.linguaflow.app.ui.theme.SageSuccess

@Composable
fun ModelLibraryScreen(vm: MainViewModel) {
    val installed by vm.installedModels.collectAsStateWithLifecycle()
    val progressMap by vm.downloadProgressMap.collectAsStateWithLifecycle()
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    var query by remember { mutableStateOf("") }

    val installedMap = installed.associateBy { it.modelId }
    val models = vm.catalog.filter {
        TranslationRouter.isModelCompatibleWithAndroid(it) &&
            (query.isBlank() || it.name.contains(query, true) || it.license.contains(query, true))
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Model Library", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search Whisper, OPUS-MT, M2M-100, MIT...") },
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp)
            )
        }

        items(models, key = { it.id }) { model ->
            val rec = installedMap[model.id]
            val prog = progressMap[model.id]
            val permitted = TranslationRouter.isLicensePermitted(model, prefs.allowNonCommercialModels)

            StudioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(model.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                    StatusPill(model.license, if (model.commercialAllowed) SageSuccess else AmberWarn)
                }
                Text(model.description, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    "${ModelVerifier.formatBytes(model.requiredStorageBytes)} · ~${model.estimatedRamMb} MB RAM · ${model.quantization}",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (prog != null) {
                    LinearProgressIndicator(progress = { prog / 100f }, modifier = Modifier.fillMaxWidth())
                    OutlinedButton(onClick = { vm.cancelModelDownload(model.id) }) { Text("Pause / Cancel ($prog%)") }
                } else if (rec?.state == "INSTALLED") {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        StatusPill("SHA-256 Verified Offline", SageSuccess)
                        OutlinedButton(onClick = { vm.deleteInstalledModel(model.id) }) { Text("Delete") }
                    }
                } else {
                    Button(enabled = permitted, onClick = { vm.downloadModel(model) }) {
                        Text(if (permitted) "Download (${ModelVerifier.formatBytes(model.requiredStorageBytes)})" else "Opt-in Required in Settings")
                    }
                }
            }
        }
    }
}

@Composable
fun LanguageExplorerScreen(vm: MainViewModel) {
    val installed by vm.installedModels.collectAsStateWithLifecycle()
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    var src by remember { mutableStateOf("de") }
    var tgt by remember { mutableStateOf("en") }
    val installedIds = installed.filter { it.state == "INSTALLED" }.map { it.modelId }.toSet()
    val compat = TranslationRouter.evaluatePairCompatibility(
        src, tgt, vm.languages, vm.catalog, installedIds, prefs.allowNonCommercialModels
    )

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Language Explorer (${vm.languages.size})", fontSize = 20.sp, fontWeight = FontWeight.Bold)
        }
        item {
            StudioCard {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LanguageSelector("From", src, vm.languages, onSelected = { src = it }, modifier = Modifier.weight(1f))
                    LanguageSelector("To", tgt, vm.languages, onSelected = { tgt = it }, modifier = Modifier.weight(1f))
                }
                StatusPill(compat.tier.name)
                Text(compat.reason, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        items(vm.languages, key = { it.code }) { lang ->
            StudioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${lang.name} (${lang.nativeName})", fontWeight = FontWeight.Medium)
                    StatusPill(lang.testedQualityStatus)
                }
                Text(
                    "Code: ${lang.code} · Script: ${lang.script} · Direction: ${lang.direction.uppercase()}",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
fun QueueScreen(vm: MainViewModel, onNavigate: (String) -> Unit) {
    val jobs by vm.jobs.collectAsStateWithLifecycle()
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Text("Processing Queue", fontSize = 20.sp, fontWeight = FontWeight.Bold) }
        if (jobs.isEmpty()) {
            item { StudioCard { Text("No jobs queued or completed.") } }
        } else {
            items(jobs, key = { it.id }) { job ->
                StudioCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(job.title, fontWeight = FontWeight.SemiBold)
                        StatusPill("${job.status.name} · ${job.stage.name}")
                    }
                    LinearProgressIndicator(progress = { job.progress / 100f }, modifier = Modifier.fillMaxWidth())
                    Text(
                        "Chunks: ${job.processedChunks}/${job.totalChunks} · Cues: ${job.cues.size}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    job.errorMessage?.let { Text(it, fontSize = 12.sp, color = CoralDanger) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            vm.selectJob(job.id)
                            onNavigate("subtitles")
                        }) { Text("Subtitles") }
                        OutlinedButton(onClick = { vm.deleteJob(job.id) }) { Text("Delete") }
                    }
                }
            }
        }
    }
}

@Composable
fun HistoryScreen(vm: MainViewModel, onNavigate: (String) -> Unit) {
    QueueScreen(vm, onNavigate)
}

@Composable
fun GlossaryScreen(vm: MainViewModel) {
    val entries by vm.glossary.collectAsStateWithLifecycle()
    val tmCount by vm.translationMemoryCount.collectAsStateWithLifecycle()
    var srcTerm by remember { mutableStateOf("") }
    var tgtTerm by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Glossary & Translation Memory", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text("Translation Memory entries cached locally: $tmCount", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        item {
            StudioCard {
                OutlinedTextField(value = srcTerm, onValueChange = { srcTerm = it }, label = { Text("Source Term") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = tgtTerm, onValueChange = { tgtTerm = it }, label = { Text("Preferred Translation") }, modifier = Modifier.fillMaxWidth())
                Button(onClick = {
                    vm.addGlossaryEntry(srcTerm, tgtTerm, "*", "*")
                    srcTerm = ""
                    tgtTerm = ""
                }) { Text("Add Glossary Rule") }
            }
        }
        items(entries, key = { it.id }) { entry ->
            StudioCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${entry.sourceTerm} -> ${entry.targetTerm}", fontWeight = FontWeight.Medium)
                    OutlinedButton(onClick = { vm.deleteGlossaryEntry(entry.id) }) { Text("Delete") }
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(vm: MainViewModel) {
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    val hardware by vm.hardware.collectAsStateWithLifecycle()

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Text("Settings", fontSize = 20.sp, fontWeight = FontWeight.Bold) }
        item {
            StudioCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Dark Graphite Theme")
                    Switch(checked = prefs.darkTheme, onCheckedChange = { v -> vm.updatePreferences { it.copy(darkTheme = v) } })
                }
                Text("Quality Profile (Recommended: ${hardware.recommendedProfile.name})", fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QualityProfile.entries.forEach { p ->
                        if (prefs.qualityProfile == p) {
                            Button(onClick = {}, modifier = Modifier.weight(1f)) { Text(p.name) }
                        } else {
                            OutlinedButton(onClick = { vm.updatePreferences { it.copy(qualityProfile = p) } }, modifier = Modifier.weight(1f)) {
                                Text(p.name)
                            }
                        }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Voice Activity Detection (VAD)")
                    Switch(checked = prefs.enableVad, onCheckedChange = { v -> vm.updatePreferences { it.copy(enableVad = v) } })
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Dual-Language Subtitles")
                    Switch(checked = prefs.dualSubtitles, onCheckedChange = { v -> vm.updatePreferences { it.copy(dualSubtitles = v) } })
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Allow Non-Commercial Models (NLLB-200)")
                    Switch(checked = prefs.allowNonCommercialModels, onCheckedChange = { v -> vm.updatePreferences { it.copy(allowNonCommercialModels = v) } })
                }
            }
        }
    }
}

@Composable
fun PrivacyScreen(vm: MainViewModel) {
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    val installed by vm.installedModels.collectAsStateWithLifecycle()
    val totalModelBytes = installed.filter { it.state == "INSTALLED" }.sumOf { it.downloadedBytes }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Text("Privacy Center", fontSize = 20.sp, fontWeight = FontWeight.Bold) }
        item {
            StudioCard {
                StatusPill("Zero Mandatory Accounts · Zero Cloud Uploads", SageSuccess)
                Text(
                    "All media extraction, audio normalization, ASR, and NMT run on-device. Model weights stored in app-private storage: ${ModelVerifier.formatBytes(totalModelBytes)}.",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Strict Offline Air-Gap Mode")
                    Switch(checked = prefs.strictOfflineMode, onCheckedChange = { v -> vm.updatePreferences { it.copy(strictOfflineMode = v) } })
                }
                Button(
                    onClick = { vm.wipeAllLocalData() },
                    colors = ButtonDefaults.buttonColors(containerColor = CoralDanger)
                ) {
                    Text("Wipe All Local Models & History")
                }
            }
        }
    }
}

@Composable
fun DiagnosticsScreen(vm: MainViewModel) {
    val hw by vm.hardware.collectAsStateWithLifecycle()
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Diagnostics & About", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                OutlinedButton(onClick = { vm.refreshHardware() }) { Text("Re-probe") }
            }
        }
        item {
            StudioCard {
                Text("Android API Level: ${hw.apiLevel}")
                Text("CPU Cores: ${hw.cpuCores} · ABIs: ${hw.abis.joinToString()}")
                Text("Available RAM: ${hw.availableRamMb} / ${hw.totalRamMb} MB")
                Text("Free Storage: ${ModelVerifier.formatBytes(hw.freeStorageBytes)}")
                Text("NNAPI Eligible: ${hw.nnapiAvailable}")
                Text("Thermal Status: ${hw.thermalStatusLabel}")
                Text("ONNX Runtime Android: v${hw.onnxRuntimeVersion}")
                Text("Native C++ JNI: ${hw.nativeBridgeSummary}")
            }
        }
    }
}
