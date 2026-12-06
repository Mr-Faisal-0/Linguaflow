package com.linguaflow.app.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.linguaflow.app.domain.QualityProfile
import com.linguaflow.app.domain.UserPreferences
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "linguaflow_prefs")

class PreferencesRepository(private val context: Context) {

    private object Keys {
        val DARK_THEME = booleanPreferencesKey("dark_theme")
        val DEFAULT_SRC = stringPreferencesKey("default_src")
        val DEFAULT_TGT = stringPreferencesKey("default_tgt")
        val PROFILE = stringPreferencesKey("quality_profile")
        val ENABLE_VAD = booleanPreferencesKey("enable_vad")
        val ENABLE_GLOSSARY = booleanPreferencesKey("enable_glossary")
        val ENABLE_PUNCT = booleanPreferencesKey("enable_punct")
        val ALLOW_NC = booleanPreferencesKey("allow_non_commercial")
        val STRICT_OFFLINE = booleanPreferencesKey("strict_offline")
        val SUBTITLE_FONT = floatPreferencesKey("subtitle_font_sp")
        val DUAL_SUBS = booleanPreferencesKey("dual_subtitles")
        val OFFSET_MS = longPreferencesKey("subtitle_offset_ms")
    }

    val preferencesFlow: Flow<UserPreferences> = context.dataStore.data.map { prefs ->
        val profileRaw = prefs[Keys.PROFILE] ?: QualityProfile.BALANCED.name
        val profile = runCatching { QualityProfile.valueOf(profileRaw) }.getOrDefault(QualityProfile.BALANCED)
        UserPreferences(
            darkTheme = prefs[Keys.DARK_THEME] ?: true,
            defaultSourceLanguage = prefs[Keys.DEFAULT_SRC] ?: "auto",
            defaultTargetLanguage = prefs[Keys.DEFAULT_TGT] ?: "en",
            qualityProfile = profile,
            enableVad = prefs[Keys.ENABLE_VAD] ?: true,
            enableGlossary = prefs[Keys.ENABLE_GLOSSARY] ?: true,
            enablePunctuationRefinement = prefs[Keys.ENABLE_PUNCT] ?: true,
            allowNonCommercialModels = prefs[Keys.ALLOW_NC] ?: false,
            strictOfflineMode = prefs[Keys.STRICT_OFFLINE] ?: false,
            subtitleFontSizeSp = prefs[Keys.SUBTITLE_FONT] ?: 17f,
            dualSubtitles = prefs[Keys.DUAL_SUBS] ?: true,
            subtitleOffsetMs = prefs[Keys.OFFSET_MS] ?: 0L
        )
    }

    suspend fun update(transform: (UserPreferences) -> UserPreferences) {
        context.dataStore.edit { prefs ->
            val current = UserPreferences(
                darkTheme = prefs[Keys.DARK_THEME] ?: true,
                defaultSourceLanguage = prefs[Keys.DEFAULT_SRC] ?: "auto",
                defaultTargetLanguage = prefs[Keys.DEFAULT_TGT] ?: "en",
                qualityProfile = runCatching {
                    QualityProfile.valueOf(prefs[Keys.PROFILE] ?: QualityProfile.BALANCED.name)
                }.getOrDefault(QualityProfile.BALANCED),
                enableVad = prefs[Keys.ENABLE_VAD] ?: true,
                enableGlossary = prefs[Keys.ENABLE_GLOSSARY] ?: true,
                enablePunctuationRefinement = prefs[Keys.ENABLE_PUNCT] ?: true,
                allowNonCommercialModels = prefs[Keys.ALLOW_NC] ?: false,
                strictOfflineMode = prefs[Keys.STRICT_OFFLINE] ?: false,
                subtitleFontSizeSp = prefs[Keys.SUBTITLE_FONT] ?: 17f,
                dualSubtitles = prefs[Keys.DUAL_SUBS] ?: true,
                subtitleOffsetMs = prefs[Keys.OFFSET_MS] ?: 0L
            )
            val next = transform(current)
            prefs[Keys.DARK_THEME] = next.darkTheme
            prefs[Keys.DEFAULT_SRC] = next.defaultSourceLanguage
            prefs[Keys.DEFAULT_TGT] = next.defaultTargetLanguage
            prefs[Keys.PROFILE] = next.qualityProfile.name
            prefs[Keys.ENABLE_VAD] = next.enableVad
            prefs[Keys.ENABLE_GLOSSARY] = next.enableGlossary
            prefs[Keys.ENABLE_PUNCT] = next.enablePunctuationRefinement
            prefs[Keys.ALLOW_NC] = next.allowNonCommercialModels
            prefs[Keys.STRICT_OFFLINE] = next.strictOfflineMode
            prefs[Keys.SUBTITLE_FONT] = next.subtitleFontSizeSp
            prefs[Keys.DUAL_SUBS] = next.dualSubtitles
            prefs[Keys.OFFSET_MS] = next.subtitleOffsetMs
        }
    }
}
