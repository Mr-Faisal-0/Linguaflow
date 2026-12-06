package com.linguaflow.app.domain

import java.util.Locale

data class SubtitleDiagnostic(
    val cueId: String,
    val charsPerSecond: Double,
    val maxLineLength: Int,
    val warnings: List<String>
)

object SubtitleCodec {

    fun formatSrtTime(ms: Long): String {
        val safe = ms.coerceAtLeast(0L)
        val h = safe / 3_600_000L
        val m = (safe % 3_600_000L) / 60_000L
        val s = (safe % 60_000L) / 1_000L
        val mil = safe % 1_000L
        return String.format(Locale.US, "%02d:%02d:%02d,%03d", h, m, s, mil)
    }

    fun formatVttTime(ms: Long): String = formatSrtTime(ms).replace(',', '.')

    fun formatAssTime(ms: Long): String {
        val safe = ms.coerceAtLeast(0L)
        val h = safe / 3_600_000L
        val m = (safe % 3_600_000L) / 60_000L
        val s = (safe % 60_000L) / 1_000L
        val cs = (safe % 1_000L) / 10L
        return String.format(Locale.US, "%d:%02d:%02d.%02d", h, m, s, cs)
    }

    fun parseTimestampToMs(raw: String): Long {
        val clean = raw.trim().replace(',', '.')
        val parts = clean.split(':')
        return when (parts.size) {
            2 -> {
                val min = parts[0].toLong()
                val sec = parts[1].toDouble()
                ((min * 60 + sec) * 1000.0).toLong()
            }
            3 -> {
                val hr = parts[0].toLong()
                val min = parts[1].toLong()
                val sec = parts[2].toDouble()
                ((hr * 3600 + min * 60 + sec) * 1000.0).toLong()
            }
            else -> throw IllegalArgumentException("Invalid timestamp: $raw")
        }
    }

    fun normalizeIndices(cues: List<SubtitleCue>): List<SubtitleCue> {
        return cues.sortedWith(compareBy<SubtitleCue> { it.startMs }.thenBy { it.endMs })
            .mapIndexed { idx, cue ->
                val start = cue.startMs.coerceAtLeast(0L)
                val end = cue.endMs.coerceAtLeast(start + 100L)
                cue.copy(index = idx + 1, startMs = start, endMs = end)
            }
    }

    fun parseSrt(content: String): List<SubtitleCue> {
        val normalized = content.removePrefix("\uFEFF").replace("\r\n", "\n").replace('\r', '\n')
        val blocks = normalized.split(Regex("\n{2,}")).map { it.trim() }.filter { it.isNotEmpty() }
        val result = mutableListOf<SubtitleCue>()
        val timingRegex = Regex("""(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})""")

        for (block in blocks) {
            val lines = block.split('\n')
            val timingIdx = lines.indexOfFirst { it.contains("-->") }
            if (timingIdx == -1) continue
            val match = timingRegex.find(lines[timingIdx]) ?: continue
            val start = parseTimestampToMs(match.groupValues[1])
            val end = parseTimestampToMs(match.groupValues[2]).coerceAtLeast(start + 50L)
            val text = lines.drop(timingIdx + 1).joinToString("\n").trim()
            val idx = result.size + 1
            result += SubtitleCue(
                id = "cue-$idx-$start",
                index = idx,
                startMs = start,
                endMs = end,
                sourceText = "",
                translatedText = text
            )
        }
        return normalizeIndices(result)
    }

    fun parseVtt(content: String): List<SubtitleCue> {
        val cleaned = content.removePrefix("\uFEFF").replace(Regex("^WEBVTT[^\n]*\n+"), "")
        return parseSrt(cleaned)
    }

    fun serialize(
        cues: List<SubtitleCue>,
        format: SubtitleFormat,
        dualMode: Boolean = false
    ): String {
        val ordered = normalizeIndices(cues)
        return when (format) {
            SubtitleFormat.SRT -> ordered.joinToString("\n\n") { cue ->
                val text = formatCueText(cue, dualMode)
                "${cue.index}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n$text"
            } + if (ordered.isNotEmpty()) "\n" else ""

            SubtitleFormat.VTT -> "WEBVTT\n\n" + ordered.joinToString("\n\n") { cue ->
                val text = formatCueText(cue, dualMode)
                "${cue.index}\n${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)}\n$text"
            } + if (ordered.isNotEmpty()) "\n" else ""

            SubtitleFormat.ASS -> buildString {
                appendLine("[Script Info]")
                appendLine("Title: LINGUAFLOW Subtitles")
                appendLine("ScriptType: v4.00+")
                appendLine("PlayResX: 1920")
                appendLine("PlayResY: 1080")
                appendLine()
                appendLine("[V4+ Styles]")
                appendLine("Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding")
                appendLine("Style: Default,Roboto,52,&H00FFFFFF,&H000088EF,&H0010141A,&H800A0D12,0,0,0,0,100,100,0,0,1,2,1,2,60,60,54,1")
                appendLine()
                appendLine("[Events]")
                appendLine("Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text")
                ordered.forEach { cue ->
                    val text = formatCueText(cue, dualMode).replace("\n", "\\N")
                    appendLine("Dialogue: 0,${formatAssTime(cue.startMs)},${formatAssTime(cue.endMs)},Default,${cue.speaker ?: ""},0,0,0,,$text")
                }
            }
        }
    }

    private fun formatCueText(cue: SubtitleCue, dualMode: Boolean): String {
        val tgt = cue.translatedText.trim()
        val src = cue.sourceText.trim()
        return if (dualMode && tgt.isNotEmpty() && src.isNotEmpty() && tgt != src) {
            "$tgt\n$src"
        } else {
            tgt.ifEmpty { src }
        }
    }

    fun findActiveCues(cues: List<SubtitleCue>, playbackMs: Long, offsetMs: Long = 0L): List<SubtitleCue> {
        val effective = playbackMs - offsetMs
        return cues.filter { effective in it.startMs..it.endMs }
    }

    fun shiftOffset(cues: List<SubtitleCue>, deltaMs: Long): List<SubtitleCue> {
        return normalizeIndices(
            cues.map { cue ->
                val dur = (cue.endMs - cue.startMs).coerceAtLeast(100L)
                val newStart = (cue.startMs + deltaMs).coerceAtLeast(0L)
                cue.copy(startMs = newStart, endMs = newStart + dur)
            }
        )
    }

    fun analyzeCue(cue: SubtitleCue): SubtitleDiagnostic {
        val text = cue.translatedText.ifBlank { cue.sourceText }.trim()
        val lines = if (text.isEmpty()) listOf("") else text.split('\n')
        val maxLen = lines.maxOfOrNull { it.length } ?: 0
        val durMs = (cue.endMs - cue.startMs).coerceAtLeast(1L)
        val cps = (text.replace(Regex("\\s+"), " ").length.toDouble() / durMs) * 1000.0
        val warnings = mutableListOf<String>()
        if (cps > 21.0) warnings += "TOO_FAST_CPS"
        if (maxLen > 42) warnings += "LINE_TOO_LONG"
        if (lines.size > 2) warnings += "TOO_MANY_LINES"
        if (durMs < 700L) warnings += "TOO_SHORT"
        return SubtitleDiagnostic(cue.id, cps, maxLen, warnings)
    }
}
