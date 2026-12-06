package com.linguaflow.app.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "jobs")
data class JobEntity(
    @PrimaryKey val id: String,
    val title: String,
    val mediaUri: String?,
    val fileName: String,
    val sourceLanguage: String,
    val targetLanguage: String,
    val profile: String,
    val status: String,
    val stage: String,
    val progress: Int,
    val processedChunks: Int,
    val totalChunks: Int,
    val activeAsrModelId: String?,
    val activeTranslationModelId: String?,
    val activeAccelerator: String?,
    val durationMs: Long,
    val errorMessage: String?,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(tableName = "cues")
data class CueEntity(
    @PrimaryKey val id: String,
    val jobId: String,
    val cueIndex: Int,
    val startMs: Long,
    val endMs: Long,
    val sourceText: String,
    val translatedText: String,
    val speaker: String?,
    val sourceLang: String?,
    val targetLang: String?,
    val confidence: Double?
)

@Entity(tableName = "installed_models")
data class InstalledModelEntity(
    @PrimaryKey val modelId: String,
    val version: String,
    val state: String,
    val downloadedBytes: Long,
    val totalBytes: Long,
    val sha256Verified: Boolean,
    val localDir: String?,
    val error: String?,
    val installedAt: Long
)

@Entity(tableName = "glossary")
data class GlossaryEntity(
    @PrimaryKey val id: String,
    val sourceTerm: String,
    val targetTerm: String,
    val sourceLang: String,
    val targetLang: String,
    val caseSensitive: Boolean,
    val isProperNoun: Boolean,
    val updatedAt: Long
)

@Entity(tableName = "translation_memory")
data class TranslationMemoryEntity(
    @PrimaryKey val key: String,
    val sourceLang: String,
    val targetLang: String,
    val sourceText: String,
    val translatedText: String,
    val modelId: String,
    val hitCount: Int,
    val lastUsedAt: Long
)

@Dao
interface JobDao {
    @Query("SELECT * FROM jobs ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<JobEntity>>

    @Query("SELECT * FROM jobs WHERE id = :id")
    suspend fun getById(id: String): JobEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(job: JobEntity)

    @Query("DELETE FROM jobs WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM jobs")
    suspend fun clearAll()
}

@Dao
interface CueDao {
    @Query("SELECT * FROM cues WHERE jobId = :jobId ORDER BY startMs ASC, cueIndex ASC")
    fun observeByJob(jobId: String): Flow<List<CueEntity>>

    @Query("SELECT * FROM cues WHERE jobId = :jobId ORDER BY startMs ASC, cueIndex ASC")
    suspend fun listByJob(jobId: String): List<CueEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(cues: List<CueEntity>)

    @Query("DELETE FROM cues WHERE jobId = :jobId")
    suspend fun deleteByJob(jobId: String)

    @Query("DELETE FROM cues WHERE id = :cueId")
    suspend fun deleteById(cueId: String)

    @Query("DELETE FROM cues")
    suspend fun clearAll()
}

@Dao
interface ModelDao {
    @Query("SELECT * FROM installed_models")
    fun observeAll(): Flow<List<InstalledModelEntity>>

    @Query("SELECT * FROM installed_models")
    suspend fun listAll(): List<InstalledModelEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: InstalledModelEntity)

    @Query("DELETE FROM installed_models WHERE modelId = :modelId")
    suspend fun deleteById(modelId: String)

    @Query("DELETE FROM installed_models")
    suspend fun clearAll()
}

@Dao
interface GlossaryDao {
    @Query("SELECT * FROM glossary ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<GlossaryEntity>>

    @Query("SELECT * FROM glossary ORDER BY updatedAt DESC")
    suspend fun listAll(): List<GlossaryEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: GlossaryEntity)

    @Query("DELETE FROM glossary WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM glossary")
    suspend fun clearAll()
}

@Dao
interface TranslationMemoryDao {
    @Query("SELECT * FROM translation_memory ORDER BY lastUsedAt DESC LIMIT 200")
    fun observeRecent(): Flow<List<TranslationMemoryEntity>>

    @Query("SELECT * FROM translation_memory WHERE `key` = :key")
    suspend fun getByKey(key: String): TranslationMemoryEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(record: TranslationMemoryEntity)

    @Query("DELETE FROM translation_memory")
    suspend fun clearAll()
}

@Database(
    entities = [
        JobEntity::class,
        CueEntity::class,
        InstalledModelEntity::class,
        GlossaryEntity::class,
        TranslationMemoryEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun jobDao(): JobDao
    abstract fun cueDao(): CueDao
    abstract fun modelDao(): ModelDao
    abstract fun glossaryDao(): GlossaryDao
    abstract fun translationMemoryDao(): TranslationMemoryDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "linguaflow.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
