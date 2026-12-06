package com.linguaflow.app.ui.components

import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.linguaflow.app.domain.LanguageInfo
import com.linguaflow.app.domain.SubtitleCodec
import com.linguaflow.app.domain.SubtitleCue
import kotlinx.coroutines.delay

@Composable
fun StudioCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = content
        )
    }
}

@Composable
fun StatusPill(text: String, color: Color = MaterialTheme.colorScheme.primary) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = color.copy(alpha = 0.14f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.3f))
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
fun LanguageSelector(
    label: String,
    selectedCode: String,
    languages: List<LanguageInfo>,
    includeAuto: Boolean = false,
    onSelected: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }
    val selectedLabel = if (selectedCode == "auto") {
        "Auto-detect"
    } else {
        languages.find { it.code == selectedCode }?.let { "${it.name} (${it.nativeName})" } ?: selectedCode
    }

    Box(modifier = modifier) {
        OutlinedButton(
            onClick = { expanded = true },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(10.dp)
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Text(label, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(selectedLabel, fontSize = 13.sp, maxLines = 1)
            }
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            if (includeAuto) {
                DropdownMenuItem(
                    text = { Text("Auto-detect speech language") },
                    onClick = {
                        expanded = false
                        onSelected("auto")
                    }
                )
            }
            languages.forEach { lang ->
                DropdownMenuItem(
                    text = { Text("${lang.name} — ${lang.nativeName} (${lang.code})") },
                    onClick = {
                        expanded = false
                        onSelected(lang.code)
                    }
                )
            }
        }
    }
}

@Composable
fun Media3SubtitlePlayer(
    mediaUri: Uri?,
    cues: List<SubtitleCue>,
    fontSizeSp: Float,
    dualSubtitles: Boolean,
    offsetMs: Long,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val player = remember { ExoPlayer.Builder(context).build() }
    var currentPosMs by remember { mutableLongStateOf(0L) }

    LaunchedEffect(mediaUri) {
        if (mediaUri != null) {
            player.setMediaItem(MediaItem.fromUri(mediaUri))
            player.prepare()
        }
    }

    LaunchedEffect(Unit) {
        while (true) {
            currentPosMs = player.currentPosition
            delay(120L)
        }
    }

    DisposableEffect(Unit) {
        onDispose { player.release() }
    }

    val activeCues = remember(cues, currentPosMs, offsetMs) {
        SubtitleCodec.findActiveCues(cues, currentPosMs, offsetMs)
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .background(Color(0xFF06070A), RoundedCornerShape(12.dp))
    ) {
        if (mediaUri != null) {
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        this.player = player
                        useController = true
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Text(
                text = "Select local video or audio above",
                color = Color(0xFF8A94A8),
                fontSize = 13.sp,
                modifier = Modifier.align(Alignment.Center)
            )
        }

        if (activeCues.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(horizontal = 14.dp, vertical = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                activeCues.forEach { cue ->
                    Surface(
                        color = Color(0xCC080A0E),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            if (cue.translatedText.isNotBlank()) {
                                Text(
                                    text = cue.translatedText,
                                    color = Color.White,
                                    fontSize = fontSizeSp.sp,
                                    textAlign = TextAlign.Center
                                )
                            }
                            if (dualSubtitles && cue.sourceText.isNotBlank() && cue.sourceText != cue.translatedText) {
                                Text(
                                    text = cue.sourceText,
                                    color = Color(0xFFB7C4DA),
                                    fontSize = (fontSizeSp * 0.8f).sp,
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
