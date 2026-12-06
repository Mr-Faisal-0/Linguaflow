package com.linguaflow.app.domain

object GlossaryProcessor {

    fun applyGlossary(
        text: String,
        entries: List<GlossaryEntry>,
        sourceLang: String,
        targetLang: String
    ): String {
        val applicable = entries.filter {
            (it.sourceLang == "*" || it.sourceLang.equals(sourceLang, ignoreCase = true)) &&
                (it.targetLang == "*" || it.targetLang.equals(targetLang, ignoreCase = true))
        }.sortedByDescending { it.sourceTerm.length }

        var result = text
        for (entry in applicable) {
            if (entry.sourceTerm.isBlank() || entry.targetTerm.isBlank()) continue
            val regexOption = if (entry.caseSensitive) emptySet() else setOf(RegexOption.IGNORE_CASE)
            val pattern = Regex("(?<!\\p{L})${Regex.escape(entry.sourceTerm)}(?!\\p{L})", regexOption)
            result = result.replace(pattern, entry.targetTerm)
        }
        return result
    }

    fun refinePunctuation(translated: String, source: String, targetLang: String): String {
        var out = translated.replace(Regex("\\s+"), " ")
            .replace(Regex("\\s+([,.;:!?।。！？])"), "$1")
            .trim()
        if (out.isEmpty()) return out
        if (out.first().isLowerCase() && targetLang !in setOf("ja", "zh", "ko")) {
            out = out.replaceFirstChar { it.uppercaseChar() }
        }
        val trimmedSrc = source.trim()
        if (trimmedSrc.endsWith("?") && !out.endsWith("?") && !out.endsWith("؟")) {
            out = if (targetLang in setOf("ar", "ur", "fa")) "$out؟" else "$out?"
        }
        return out
    }
}
