package com.linguaflow.app.features

import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.linguaflow.app.core.HardwareInspector
import com.linguaflow.app.data.AppDatabase
import com.linguaflow.app.data.CueEntity
import com.linguaflow.app.data.GlossaryEntity
import com.linguaflow.app.data.InstalledModelEntity
import com.linguaflow.app.data.JobEntity
import com.linguaflow.app.data.MediaAudioExtractor
import com.linguaflow.app.data.ModelDownloader
import com.linguaflow.app.data.OnDeviceInferenceEngine
import com.linguaflow.app.data.PreferencesRepository
import com.linguaflow.app.data.RegistryRepository
import com.linguaflow.app.data.TranslationMemoryEntity
import com.linguaflow.app.domain.GlossaryEntry
import com.linguaflow.app.domain.GlossaryProcessor
import com.linguaflow.app.domain.HardwareSnapshot
import com.linguaflow.app.domain.InstalledModelRecord
import com.linguaflow.app.domain.JobStatus
import com.linguaflow.app.domain.LanguageInfo
import com.linguaflow.app.domain.MediaMetadataInfo
import com.linguaflow.app.domain.ModelCatalogEntry
import com.linguaflow.app.domain.ProcessingStage
import com.linguaflow.app.domain.QualityProfile
import com.linguaflow.app.domain.SubtitleCodec
import com.linguaflow.app.domain.SubtitleCue
import com.linguaflow.app.domain.SubtitleFormat
import com.linguaflow.app.domain.TranslationJob
import com.linguaflow.app.domain.TranslationRouter
import com.linguaflow.app.domain.UserPreferences
import com.linguaflow.app.services.LiveAudioCaptureManager
import com.linguaflow.app.services.ModelDownloadWorker
import com.linguaflow.app.services.TranslationForegroundService
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val appContext: Context
        get() = getApplication<Application>().applicationContext

    private val db = AppDatabase.getInstance(application)
    private val prefsRepo = PreferencesRepository(application)
    private val registry = RegistryRepository(application)
    private val downloader = ModelDownloader(application)
    private val inferenceEngine = OnDeviceInferenceEngine(application)
    private val liveAudioManager = LiveAudioCaptureManager()

    val catalog: List<ModelCatalogEntry> = registry.catalog
    val languages: List<LanguageInfo> = registry.languages

    val preferences: StateFlow<UserPreferences> = prefsRepo.preferencesFlow.stateIn(
        viewModelScope,
        SharingStarted.Eagerly,
        UserPreferences()
    )

    val installedModels: StateFlow<List<InstalledModelRecord>> = db.modelDao().observeAll()
        .map { rows ->
            rows.map {
                InstalledModelRecord(
                    modelId = it.modelId,
                    version = it.version,
                    state = it.state,
                    downloadedBytes = it.downloadedBytes,
                    totalBytes = it.totalBytes,
                    sha256Verified = it.sha256Verified,
                    localDir = it.localDir,
                    error = it.error
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val glossary: StateFlow<List<GlossaryEntry>> = db.glossaryDao().observeAll()
        .map { list ->
            list.map {
                GlossaryEntry(
                    id = it.id,
                    sourceTerm = it.sourceTerm,
                    targetTerm = it.targetTerm,
                    sourceLang = it.sourceLang,
                    targetLang = it.targetLang,
                    caseSensitive = it.caseSensitive,
                    isProperNoun = it.isProperNoun
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val translationMemoryCount: StateFlow<Int> = db.translationMemoryDao().observeRecent()
        .map { it.size }
        .stateIn(viewModelScope, SharingStarted.Eagerly, 0)

    private val _activeJobId = MutableStateFlow<String?>(null)
    val activeJobId: StateFlow<String?> = _activeJobId.asStateFlow()

    val jobs: StateFlow<List<TranslationJob>> = db.jobDao().observeAll()
        .map { rows ->
            rows.map { row ->
                val cues = db.cueDao().listByJob(row.id).map { c ->
                    SubtitleCue(
                        id = c.id,
                        index = c.cueIndex,
                        startMs = c.startMs,
                        endMs = c.endMs,
                        sourceText = c.sourceText,
                        translatedText = c.translatedText,
                        speaker = c.speaker,
                        sourceLang = c.sourceLang,
                        targetLang = c.targetLang,
                        confidence = c.confidence
                    )
                }
                TranslationJob(
                    id = row.id,
                    title = row.title,
                    mediaUri = row.mediaUri,
                    fileName = row.fileName,
                    sourceLanguage = row.sourceLanguage,
                    targetLanguage = row.targetLanguage,
                    profile = runCatching { QualityProfile.valueOf(row.profile) }.getOrDefault(QualityProfile.BALANCED),
                    status = runCatching { JobStatus.valueOf(row.status) }.getOrDefault(JobStatus.QUEUED),
                    stage = runCatching { ProcessingStage.valueOf(row.stage) }.getOrDefault(ProcessingStage.IDLE),
                    progress = row.progress,
                    processedChunks = row.processedChunks,
                    totalChunks = row.totalChunks,
                    activeAsrModelId = row.activeAsrModelId,
                    activeTranslationModelId = row.activeTranslationModelId,
                    activeAccelerator = row.activeAccelerator,
                    durationMs = row.durationMs,
                    cues = cues,
                    errorMessage = row.errorMessage,
                    createdAt = row.createdAt,
                    updatedAt = row.updatedAt
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val activeJob: StateFlow<TranslationJob?> = combine(jobs, _activeJobId) { list, id ->
        list.find { it.id == id } ?: list.firstOrNull()
    }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val _selectedMediaUri = MutableStateFlow<Uri?>(null)
    val selectedMediaUri: StateFlow<Uri?> = _selectedMediaUri.asStateFlow()

    private val _selectedMediaMeta = MutableStateFlow<MediaMetadataInfo?>(null)
    val selectedMediaMeta: StateFlow<MediaMetadataInfo?> = _selectedMediaMeta.asStateFlow()

    private val _hardware = MutableStateFlow(HardwareInspector.inspect(application))
    val hardware: StateFlow<HardwareSnapshot> = _hardware.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    private val _downloadProgressMap = MutableStateFlow<Map<String, Int>>(emptyMap())
    val downloadProgressMap: StateFlow<Map<String, Int>> = _downloadProgressMap.asStateFlow()

    private val _liveCues = MutableStateFlow<List<SubtitleCue>>(emptyList())
    val liveCues: StateFlow<List<SubtitleCue>> = _liveCues.asStateFlow()

    private val _liveRunning = MutableStateFlow(false)
    val liveRunning: StateFlow<Boolean> = _liveRunning.asStateFlow()

    private val _livePaused = MutableStateFlow(false)
    val livePaused: StateFlow<Boolean> = _livePaused.asStateFlow()

    private val _liveLevel = MutableStateFlow(0f)
    val liveLevel: StateFlow<Float> = _liveLevel.asStateFlow()

    private val _liveStatusText = MutableStateFlow("Grant microphone permission when ready.")
    val liveStatusText: StateFlow<String> = _liveStatusText.asStateFlow()

    private var activeProcessingCoroutine: Job? = null

    fun refreshHardware() {
        _hardware.value = HardwareInspector.inspect(appContext)
    }

    fun selectJob(jobId: String) {
        _activeJobId.value = jobId
        val found = jobs.value.find { it.id == jobId }
        if (found?.mediaUri != null) {
            runCatching { Uri.parse(found.mediaUri) }.getOrNull()?.let { _selectedMediaUri.value = it }
        }
    }

    fun onMediaPicked(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                appContext.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
            val meta = runCatching { MediaAudioExtractor.inspectUri(appContext, uri) }.getOrNull()
            _selectedMediaUri.value = uri
            _selectedMediaMeta.value = meta
            if (meta != null) {
                _statusBanner.value = "Loaded ${meta.fileName}"
            }
        }
    }

    fun startTranslationPipeline(sourceLanguage: String, targetLanguage: String) {
        val uri = _selectedMediaUri.value ?: run {
            _statusBanner.value = "Select a local media file first."
            return
        }
        val meta = _selectedMediaMeta.value ?: MediaMetadataInfo("media", "video/*", 0L, 0L)
        val prefs = preferences.value
        val installedIds = installedModels.value.filter { it.state == "INSTALLED" }.map { it.modelId }.toSet()

        val route = TranslationRouter.selectRoute(
            sourceLanguage = sourceLanguage,
            targetLanguage = targetLanguage,
            profile = prefs.qualityProfile,
            languages = languages,
            catalog = catalog,
            installedIds = installedIds,
            allowNonCommercial = prefs.allowNonCommercialModels,
            strictOfflineMode = prefs.strictOfflineMode
        )

        if (route.blockedReason != null || route.asrModel == null) {
            _statusBanner.value = route.blockedReason ?: "No compatible route available."
            return
        }

        val now = System.currentTimeMillis()
        val jobId = "job-${UUID.randomUUID().toString().take(8)}"
        _activeJobId.value = jobId

        activeProcessingCoroutine?.cancel()
        activeProcessingCoroutine = viewModelScope.launch(Dispatchers.IO) {
            val baseEntity = JobEntity(
                id = jobId,
                title = meta.fileName.substringBeforeLast('.'),
                mediaUri = uri.toString(),
                fileName = meta.fileName,
                sourceLanguage = sourceLanguage,
                targetLanguage = targetLanguage,
                profile = prefs.qualityProfile.name,
                status = JobStatus.RUNNING.name,
                stage = ProcessingStage.EXTRACTING_AUDIO.name,
                progress = 8,
                processedChunks = 0,
                totalChunks = 0,
                activeAsrModelId = route.asrModel.id,
                activeTranslationModelId = route.translationModel?.id,
                activeAccelerator = null,
                durationMs = meta.durationMs,
                errorMessage = null,
                createdAt = now,
                updatedAt = now
            )
            db.jobDao().upsert(baseEntity)
            TranslationForegroundService.updateStatus(
                appContext,
                "Translating ${meta.fileName}",
                "Extracting 16 kHz audio stream",
                10,
                mode = TranslationForegroundService.CaptureMode.DATA_SYNC
            )

            try {
                // Verify models are downloaded & valid before inference
                val readyRes = inferenceEngine.verifyReadyModelsForInference(route.asrModel, route.translationModel)
                if (readyRes.isFailure) {
                    throw readyRes.exceptionOrNull()!!
                }
                val accel = readyRes.getOrThrow()

                val extracted = MediaAudioExtractor.extract16kMonoPcm(appContext, uri) { frac ->
                    viewModelScope.launch(Dispatchers.IO) {
                        db.jobDao().upsert(
                            baseEntity.copy(
                                progress = 10 + (frac * 15).toInt(),
                                updatedAt = System.currentTimeMillis()
                            )
                        )
                    }
                }

                db.jobDao().upsert(
                    baseEntity.copy(
                        stage = ProcessingStage.RUNNING_VAD.name,
                        progress = 26,
                        activeAccelerator = accel,
                        durationMs = extracted.durationMs,
                        updatedAt = System.currentTimeMillis()
                    )
                )

                val chunkSec = when (prefs.qualityProfile) {
                    QualityProfile.FAST -> 20
                    QualityProfile.BALANCED -> 25
                    QualityProfile.MAX_QUALITY -> 30
                }
                val (vadChunks, vadLabel) = inferenceEngine.chunkAndRunVad(
                    extracted.pcm16kMono,
                    chunkDurationSec = chunkSec,
                    overlapSec = 2,
                    enableVad = prefs.enableVad
                )
                val speechChunks = vadChunks.filter { it.hasSpeech }
                val total = speechChunks.size
                db.jobDao().upsert(
                    baseEntity.copy(
                        stage = ProcessingStage.TRANSCRIBING.name,
                        totalChunks = total,
                        progress = 30,
                        activeAccelerator = "$accel · $vadLabel",
                        updatedAt = System.currentTimeMillis()
                    )
                )

                val allCues = mutableListOf<SubtitleCue>()
                val currentGlossary = glossary.value

                for ((idx, chunk) in speechChunks.withIndex()) {
                    val pct = 30 + (((idx + 1).toDouble() / total.coerceAtLeast(1)) * 66).toInt()
                    TranslationForegroundService.updateStatus(
                        appContext,
                        "Translating ${meta.fileName}",
                        "Chunk ${idx + 1}/$total via ${route.asrModel.name}",
                        pct,
                        mode = TranslationForegroundService.CaptureMode.DATA_SYNC
                    )

                    val transcript = inferenceEngine.transcribeWithWhisperOnnx(
                        model = route.asrModel,
                        pcm16k = chunk.samples,
                        sourceLang = sourceLanguage,
                        translateToEnglish = route.useWhisperDirectToEnglish
                    )

                    if (transcript.isNotBlank()) {
                        val effectiveSourceLang = if (sourceLanguage == "auto") {
                            TranslationRouter.inferProbableSourceLanguage(transcript, targetLanguage)
                        } else {
                            sourceLanguage
                        }
                        var translated = transcript
                        if (route.requiresTranslation && !route.useWhisperDirectToEnglish && route.translationModel != null) {
                            val tmKey = "$effectiveSourceLang:$targetLanguage:${route.translationModel.id}:${transcript.lowercase()}"
                            val cached = db.translationMemoryDao().getByKey(tmKey)
                            translated = if (cached != null) {
                                db.translationMemoryDao().upsert(
                                    cached.copy(hitCount = cached.hitCount + 1, lastUsedAt = System.currentTimeMillis())
                                )
                                cached.translatedText
                            } else {
                                val out = inferenceEngine.translateWithOnnxSeq2Seq(
                                    model = route.translationModel,
                                    sourceText = transcript,
                                    sourceLang = effectiveSourceLang,
                                    targetLang = targetLanguage,
                                    languages = languages
                                )
                                val refined = if (prefs.enablePunctuationRefinement) {
                                    GlossaryProcessor.refinePunctuation(out, transcript, targetLanguage)
                                } else out
                                db.translationMemoryDao().upsert(
                                    TranslationMemoryEntity(
                                        key = tmKey,
                                        sourceLang = effectiveSourceLang,
                                        targetLang = targetLanguage,
                                        sourceText = transcript,
                                        translatedText = refined,
                                        modelId = route.translationModel.id,
                                        hitCount = 1,
                                        lastUsedAt = System.currentTimeMillis()
                                    )
                                )
                                refined
                            }
                        }

                        if (prefs.enableGlossary) {
                            translated = GlossaryProcessor.applyGlossary(
                                translated,
                                currentGlossary,
                                sourceLanguage,
                                targetLanguage
                            )
                        }

                        val cue = SubtitleCue(
                            id = "cue-$jobId-${allCues.size + 1}",
                            index = allCues.size + 1,
                            startMs = chunk.startMs,
                            endMs = chunk.endMs,
                            sourceText = if (route.useWhisperDirectToEnglish) "" else transcript,
                            translatedText = translated,
                            sourceLang = sourceLanguage,
                            targetLang = targetLanguage,
                            confidence = null
                        )
                        allCues += cue
                        db.cueDao().upsertAll(
                            listOf(
                                CueEntity(
                                    id = cue.id,
                                    jobId = jobId,
                                    cueIndex = cue.index,
                                    startMs = cue.startMs,
                                    endMs = cue.endMs,
                                    sourceText = cue.sourceText,
                                    translatedText = cue.translatedText,
                                    speaker = null,
                                    sourceLang = cue.sourceLang,
                                    targetLang = cue.targetLang,
                                    confidence = null
                                )
                            )
                        )
                    }

                    db.jobDao().upsert(
                        baseEntity.copy(
                            stage = ProcessingStage.TRANSLATING.name,
                            processedChunks = idx + 1,
                            totalChunks = total,
                            progress = pct,
                            activeAccelerator = "$accel · $vadLabel",
                            durationMs = extracted.durationMs,
                            updatedAt = System.currentTimeMillis()
                        )
                    )
                }

                db.jobDao().upsert(
                    baseEntity.copy(
                        status = JobStatus.COMPLETED.name,
                        stage = ProcessingStage.COMPLETED.name,
                        processedChunks = total,
                        totalChunks = total,
                        progress = 100,
                        activeAccelerator = "$accel · $vadLabel",
                        durationMs = extracted.durationMs,
                        updatedAt = System.currentTimeMillis()
                    )
                )
                _statusBanner.value = "Completed ${allCues.size} synchronized subtitle cues."
            } catch (_: CancellationException) {
                db.jobDao().upsert(
                    baseEntity.copy(
                        status = JobStatus.CANCELLED.name,
                        stage = ProcessingStage.CANCELLED.name,
                        errorMessage = "Cancelled by user",
                        updatedAt = System.currentTimeMillis()
                    )
                )
            } catch (t: Throwable) {
                db.jobDao().upsert(
                    baseEntity.copy(
                        status = JobStatus.FAILED.name,
                        stage = ProcessingStage.FAILED.name,
                        errorMessage = t.message ?: "Processing error",
                        updatedAt = System.currentTimeMillis()
                    )
                )
                _statusBanner.value = t.message ?: "Processing error"
            } finally {
                TranslationForegroundService.stop(appContext)
            }
        }
    }

    fun cancelActiveJob() {
        activeProcessingCoroutine?.cancel()
        TranslationForegroundService.stop(appContext)
    }

    fun startLiveMicTranslation(sourceLang: String, targetLang: String) {
        startLiveCaptureInternal(
            isPlaybackCapture = false,
            resultCode = null,
            projectionData = null,
            sourceLang = sourceLang,
            targetLang = targetLang
        )
    }

    fun startLivePlaybackCapture(
        resultCode: Int,
        projectionData: Intent,
        sourceLang: String,
        targetLang: String
    ) {
        startLiveCaptureInternal(
            isPlaybackCapture = true,
            resultCode = resultCode,
            projectionData = projectionData,
            sourceLang = sourceLang,
            targetLang = targetLang
        )
    }

    private fun startLiveCaptureInternal(
        isPlaybackCapture: Boolean,
        resultCode: Int?,
        projectionData: Intent?,
        sourceLang: String,
        targetLang: String
    ) {
        val prefs = preferences.value
        val installedIds = installedModels.value.filter { it.state == "INSTALLED" }.map { it.modelId }.toSet()
        val route = TranslationRouter.selectRoute(
            sourceLanguage = sourceLang,
            targetLanguage = targetLang,
            profile = QualityProfile.FAST,
            languages = languages,
            catalog = catalog,
            installedIds = installedIds,
            allowNonCommercial = prefs.allowNonCommercialModels,
            strictOfflineMode = prefs.strictOfflineMode
        )

        if (route.blockedReason != null || route.asrModel == null) {
            _liveStatusText.value = route.blockedReason ?: "ASR model unavailable."
            return
        }

        val ready = inferenceEngine.verifyReadyModelsForInference(route.asrModel, route.translationModel)
        if (ready.isFailure) {
            _liveStatusText.value = ready.exceptionOrNull()?.message ?: "Download ASR model first."
            return
        }

        _liveCues.value = emptyList()
        _liveRunning.value = true
        _livePaused.value = false
        val sessionStart = System.currentTimeMillis()
        _liveStatusText.value = if (isPlaybackCapture) {
            "Capturing playback audio via ${route.asrModel.name}..."
        } else {
            "Listening via ${route.asrModel.name}..."
        }

        val onWindow: (FloatArray) -> Unit = { pcm ->
            viewModelScope.launch(Dispatchers.IO) {
                runCatching {
                    val spoken = inferenceEngine.transcribeWithWhisperOnnx(
                        route.asrModel,
                        pcm,
                        sourceLang,
                        route.useWhisperDirectToEnglish
                    )
                    if (spoken.isNotBlank()) {
                        val effectiveSourceLang = if (sourceLang == "auto") {
                            TranslationRouter.inferProbableSourceLanguage(spoken, targetLang)
                        } else {
                            sourceLang
                        }
                        var translated = spoken
                        if (route.requiresTranslation && !route.useWhisperDirectToEnglish && route.translationModel != null) {
                            translated = inferenceEngine.translateWithOnnxSeq2Seq(
                                model = route.translationModel,
                                sourceText = spoken,
                                sourceLang = effectiveSourceLang,
                                targetLang = targetLang,
                                languages = languages
                            )
                        }
                        if (prefs.enableGlossary) {
                            translated = GlossaryProcessor.applyGlossary(translated, glossary.value, effectiveSourceLang, targetLang)
                        }
                        val elapsed = (System.currentTimeMillis() - sessionStart).coerceAtLeast(1000L)
                        val nextIdx = _liveCues.value.size + 1
                        val cue = SubtitleCue(
                            id = "live-$sessionStart-$nextIdx",
                            index = nextIdx,
                            startMs = (elapsed - 4000L).coerceAtLeast(0L),
                            endMs = elapsed,
                            sourceText = if (route.useWhisperDirectToEnglish) "" else spoken,
                            translatedText = translated,
                            sourceLang = effectiveSourceLang,
                            targetLang = targetLang
                        )
                        _liveCues.value = _liveCues.value + cue
                    }
                }.onFailure { _liveStatusText.value = it.message ?: "Live inference warning" }
            }
        }

        if (isPlaybackCapture && resultCode != null && projectionData != null) {
            // Start foreground service with MEDIA_PROJECTION type BEFORE calling getMediaProjection (Android 14+ requirement)
            TranslationForegroundService.requestPlaybackProjection(
                context = appContext,
                title = "LINGUAFLOW Live Playback",
                detail = "Translating playback audio (${route.asrModel.name})",
                resultCode = resultCode,
                resultData = projectionData,
                onReady = { projection ->
                    liveAudioManager.startPermittedPlaybackCapture(
                        projection,
                        viewModelScope,
                        onLevel = { _liveLevel.value = it },
                        onWindowReady = onWindow,
                        onError = {
                            _liveStatusText.value = it
                            stopLiveTranslation()
                        }
                    )
                },
                onError = { err ->
                    _liveStatusText.value = err
                    stopLiveTranslation()
                }
            )
        } else {
            TranslationForegroundService.updateStatus(
                context = appContext,
                title = "LINGUAFLOW Live Translate",
                detail = "Listening on device (${route.asrModel.name})",
                progress = 0,
                isMic = true,
                mode = TranslationForegroundService.CaptureMode.MICROPHONE
            )
            liveAudioManager.startMicrophoneCapture(
                viewModelScope,
                onLevel = { _liveLevel.value = it },
                onWindowReady = onWindow,
                onError = {
                    _liveStatusText.value = it
                    stopLiveTranslation()
                }
            )
        }
    }

    fun toggleLivePause() {
        val next = !_livePaused.value
        _livePaused.value = next
        liveAudioManager.setPaused(next)
        _liveStatusText.value = if (next) "Paused" else "Listening..."
    }

    fun stopLiveTranslation() {
        liveAudioManager.stop()
        _liveRunning.value = false
        _livePaused.value = false
        _liveLevel.value = 0f
        _liveStatusText.value = "Stopped"
        TranslationForegroundService.stop(appContext)
    }

    fun saveLiveSessionToHistory(sourceLang: String, targetLang: String) {
        val cues = _liveCues.value
        if (cues.isEmpty()) return
        viewModelScope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            val jobId = "live-${now}"
            db.jobDao().upsert(
                JobEntity(
                    id = jobId,
                    title = "Live Session",
                    mediaUri = null,
                    fileName = "live_capture",
                    sourceLanguage = sourceLang,
                    targetLanguage = targetLang,
                    profile = QualityProfile.FAST.name,
                    status = JobStatus.COMPLETED.name,
                    stage = ProcessingStage.COMPLETED.name,
                    progress = 100,
                    processedChunks = cues.size,
                    totalChunks = cues.size,
                    activeAsrModelId = null,
                    activeTranslationModelId = null,
                    activeAccelerator = "AudioRecord + ONNX",
                    durationMs = cues.lastOrNull()?.endMs ?: 0L,
                    errorMessage = null,
                    createdAt = now,
                    updatedAt = now
                )
            )
            db.cueDao().upsertAll(
                cues.map {
                    CueEntity(
                        id = it.id,
                        jobId = jobId,
                        cueIndex = it.index,
                        startMs = it.startMs,
                        endMs = it.endMs,
                        sourceText = it.sourceText,
                        translatedText = it.translatedText,
                        speaker = null,
                        sourceLang = it.sourceLang,
                        targetLang = it.targetLang,
                        confidence = null
                    )
                }
            )
            _activeJobId.value = jobId
            _statusBanner.value = "Saved live transcript to History."
        }
    }

    fun downloadModel(model: ModelCatalogEntry) {
        val prefs = preferences.value
        if (prefs.strictOfflineMode) {
            _statusBanner.value = "Disable Strict Offline Mode in Privacy Center to download models."
            return
        }
        if (!TranslationRouter.isLicensePermitted(model, prefs.allowNonCommercialModels)) {
            _statusBanner.value = "${model.name} (${model.license}) requires opting into Non-Commercial models in Settings."
            return
        }

        val req = OneTimeWorkRequestBuilder<ModelDownloadWorker>()
            .setInputData(workDataOf(ModelDownloadWorker.KEY_MODEL_ID to model.id))
            .build()

        val wm = WorkManager.getInstance(appContext)
        wm.enqueueUniqueWork("download_${model.id}", ExistingWorkPolicy.REPLACE, req)

        viewModelScope.launch {
            wm.getWorkInfoByIdFlow(req.id).collect { info ->
                if (info == null) return@collect
                val pct = info.progress.getInt(ModelDownloadWorker.KEY_PROGRESS, -1)
                if (pct >= 0) {
                    _downloadProgressMap.value = _downloadProgressMap.value + (model.id to pct)
                }
                if (info.state.isFinished) {
                    _downloadProgressMap.value = _downloadProgressMap.value - model.id
                }
            }
        }
    }

    fun cancelModelDownload(modelId: String) {
        WorkManager.getInstance(appContext).cancelUniqueWork("download_$modelId")
        _downloadProgressMap.value = _downloadProgressMap.value - modelId
    }

    fun deleteInstalledModel(modelId: String) {
        viewModelScope.launch(Dispatchers.IO) {
            downloader.deleteModelFiles(modelId)
            db.modelDao().deleteById(modelId)
        }
    }

    fun updateCueText(cueId: String, newTranslatedText: String) {
        val job = activeJob.value ?: return
        val target = job.cues.find { it.id == cueId } ?: return
        viewModelScope.launch(Dispatchers.IO) {
            db.cueDao().upsertAll(
                listOf(
                    CueEntity(
                        id = target.id,
                        jobId = job.id,
                        cueIndex = target.index,
                        startMs = target.startMs,
                        endMs = target.endMs,
                        sourceText = target.sourceText,
                        translatedText = newTranslatedText,
                        speaker = target.speaker,
                        sourceLang = target.sourceLang,
                        targetLang = target.targetLang,
                        confidence = target.confidence
                    )
                )
            )
        }
    }

    fun shiftActiveJobOffset(deltaMs: Long) {
        val job = activeJob.value ?: return
        val shifted = SubtitleCodec.shiftOffset(job.cues, deltaMs)
        viewModelScope.launch(Dispatchers.IO) {
            db.cueDao().upsertAll(
                shifted.map {
                    CueEntity(
                        id = it.id,
                        jobId = job.id,
                        cueIndex = it.index,
                        startMs = it.startMs,
                        endMs = it.endMs,
                        sourceText = it.sourceText,
                        translatedText = it.translatedText,
                        speaker = it.speaker,
                        sourceLang = it.sourceLang,
                        targetLang = it.targetLang,
                        confidence = it.confidence
                    )
                }
            )
        }
    }

    fun exportActiveJobSubtitles(uri: Uri, format: SubtitleFormat, dualMode: Boolean) {
        val cues = activeJob.value?.cues ?: return
        val content = SubtitleCodec.serialize(cues, format, dualMode)
        viewModelScope.launch(Dispatchers.IO) {
            appContext.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(content) }
            _statusBanner.value = "Exported ${format.name} subtitles (${cues.size} cues)."
        }
    }

    fun importSubtitlesFromUri(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            val raw = appContext.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: return@launch
            val cues = if (raw.trimStart().startsWith("WEBVTT")) {
                SubtitleCodec.parseVtt(raw)
            } else {
                SubtitleCodec.parseSrt(raw)
            }
            val now = System.currentTimeMillis()
            val jobId = "import-${now}"
            db.jobDao().upsert(
                JobEntity(
                    id = jobId,
                    title = "Imported Subtitles",
                    mediaUri = null,
                    fileName = "imported.srt",
                    sourceLanguage = preferences.value.defaultSourceLanguage,
                    targetLanguage = preferences.value.defaultTargetLanguage,
                    profile = preferences.value.qualityProfile.name,
                    status = JobStatus.COMPLETED.name,
                    stage = ProcessingStage.COMPLETED.name,
                    progress = 100,
                    processedChunks = 1,
                    totalChunks = 1,
                    activeAsrModelId = null,
                    activeTranslationModelId = null,
                    activeAccelerator = null,
                    durationMs = cues.lastOrNull()?.endMs ?: 0L,
                    errorMessage = null,
                    createdAt = now,
                    updatedAt = now
                )
            )
            db.cueDao().upsertAll(
                cues.map {
                    CueEntity(
                        id = it.id,
                        jobId = jobId,
                        cueIndex = it.index,
                        startMs = it.startMs,
                        endMs = it.endMs,
                        sourceText = it.sourceText,
                        translatedText = it.translatedText,
                        speaker = it.speaker,
                        sourceLang = it.sourceLang,
                        targetLang = it.targetLang,
                        confidence = null
                    )
                }
            )
            _activeJobId.value = jobId
            _statusBanner.value = "Imported ${cues.size} subtitle cues."
        }
    }

    fun deleteJob(jobId: String) {
        viewModelScope.launch(Dispatchers.IO) {
            db.cueDao().deleteByJob(jobId)
            db.jobDao().deleteById(jobId)
        }
    }

    fun addGlossaryEntry(sourceTerm: String, targetTerm: String, sourceLang: String, targetLang: String) {
        if (sourceTerm.isBlank() || targetTerm.isBlank()) return
        viewModelScope.launch(Dispatchers.IO) {
            db.glossaryDao().upsert(
                GlossaryEntity(
                    id = "gloss-${UUID.randomUUID().toString().take(8)}",
                    sourceTerm = sourceTerm.trim(),
                    targetTerm = targetTerm.trim(),
                    sourceLang = sourceLang,
                    targetLang = targetLang,
                    caseSensitive = false,
                    isProperNoun = true,
                    updatedAt = System.currentTimeMillis()
                )
            )
        }
    }

    fun deleteGlossaryEntry(id: String) {
        viewModelScope.launch(Dispatchers.IO) { db.glossaryDao().deleteById(id) }
    }

    fun updatePreferences(transform: (UserPreferences) -> UserPreferences) {
        viewModelScope.launch { prefsRepo.update(transform) }
    }

    fun wipeAllLocalData() {
        viewModelScope.launch(Dispatchers.IO) {
            db.cueDao().clearAll()
            db.jobDao().clearAll()
            db.modelDao().clearAll()
            db.glossaryDao().clearAll()
            db.translationMemoryDao().clearAll()
            inferenceEngine.modelsRootDir().deleteRecursively()
            _statusBanner.value = "All local models, history, and databases wiped."
        }
    }

    fun dismissBanner() {
        _statusBanner.value = null
    }

    override fun onCleared() {
        super.onCleared()
        liveAudioManager.stop()
        inferenceEngine.close()
    }
}
