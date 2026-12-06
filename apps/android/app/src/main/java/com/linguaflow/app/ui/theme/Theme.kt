package com.linguaflow.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val GraphiteBg = Color(0xFF0B0D11)
val GraphitePanel = Color(0xFF12151C)
val GraphiteSurface = Color(0xFF171B24)
val GraphiteElevated = Color(0xFF1D222E)
val CobaltAccent = Color(0xFF4F7DF3)
val SageSuccess = Color(0xFF34C78D)
val AmberWarn = Color(0xFFE8A444)
val CoralDanger = Color(0xFFE46464)

private val DarkColors = darkColorScheme(
    primary = CobaltAccent,
    onPrimary = Color.White,
    secondary = SageSuccess,
    onSecondary = Color(0xFF071A12),
    background = GraphiteBg,
    onBackground = Color(0xFFF2F4F8),
    surface = GraphiteSurface,
    onSurface = Color(0xFFF2F4F8),
    surfaceVariant = GraphiteElevated,
    onSurfaceVariant = Color(0xFFA1ABBE),
    outline = Color(0x22FFFFFF),
    error = CoralDanger
)

private val LightColors = lightColorScheme(
    primary = Color(0xFF3864DE),
    onPrimary = Color.White,
    secondary = Color(0xFF169963),
    background = Color(0xFFF4F6F9),
    onBackground = Color(0xFF10141C),
    surface = Color.White,
    onSurface = Color(0xFF10141C),
    surfaceVariant = Color(0xFFEEF1F6),
    onSurfaceVariant = Color(0xFF4E596E),
    outline = Color(0x1F10141C),
    error = Color(0xFFC93B3B)
)

@Composable
fun LinguaflowTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
