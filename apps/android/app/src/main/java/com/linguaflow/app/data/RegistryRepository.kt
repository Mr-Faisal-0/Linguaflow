package com.linguaflow.app.data

import android.content.Context
import com.linguaflow.app.domain.CatalogPayload
import com.linguaflow.app.domain.LanguageInfo
import com.linguaflow.app.domain.LanguagesPayload
import com.linguaflow.app.domain.ModelCatalogEntry
import kotlinx.serialization.json.Json

class RegistryRepository(private val context: Context) {

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    val catalog: List<ModelCatalogEntry> by lazy {
        val raw = context.assets.open("catalog.json").bufferedReader().use { it.readText() }
        json.decodeFromString<CatalogPayload>(raw).models
    }

    val languages: List<LanguageInfo> by lazy {
        val raw = context.assets.open("languages.json").bufferedReader().use { it.readText() }
        json.decodeFromString<LanguagesPayload>(raw).languages
    }
}
