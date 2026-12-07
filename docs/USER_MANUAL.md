# LINGUAFLOW — Complete User Manual (Web & Android)

**Tagline:** *Your Media. Your Language. Your Device.*
**Core Principle:** LINGUAFLOW is a local-first AI media translation and subtitle studio. No user account is required, no media or audio ever leaves your device, and once models are downloaded you can work 100% offline.

* **Live Web Application:** [https://mr-faisal-0.github.io/Linguaflow/](https://mr-faisal-0.github.io/Linguaflow/)
* **Android APK (v1.0.0 Release):** [https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.0](https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.0)
* **Source Repository:** [https://github.com/Mr-Faisal-0/Linguaflow](https://github.com/Mr-Faisal-0/Linguaflow)

---

## Table of Contents

1. [Installation & Setup (Web & Android)](#1-installation--setup-web--android)
2. [Understanding Models, Languages & Profiles](#2-understanding-models-languages--profiles)
3. [Web Application Manual (All 12 Modules)](#3-web-application-manual-all-12-modules)
4. [Android Application Manual (All 12 Modules)](#4-android-application-manual-all-12-modules)
5. [Real-World Step-by-Step Workflows](#5-real-world-step-by-step-workflows)
6. [Troubleshooting & Platform Notes](#6-troubleshooting--platform-notes)

---

## 1. Installation & Setup (Web & Android)

### A. Web Application (Desktop, Tablet & Mobile Browsers)

1. Open **[https://mr-faisal-0.github.io/Linguaflow/](https://mr-faisal-0.github.io/Linguaflow/)** in a modern browser.
   * **Recommended browsers:** Chromium-based desktop browsers (Chrome, Edge, Brave) for WebGPU acceleration and `Tab Audio` capture support; Safari and Firefox run via WebAssembly (WASM) fallback.
2. **Optional — Install as an Offline App (PWA):**
   * On desktop Chrome/Edge, click the **Install app** icon in the address bar (or open the browser menu -> **Save and share / Apps -> Install LINGUAFLOW**).
   * On Android Chrome / iOS Safari, open the browser menu -> **Add to Home screen / Install app**.
   * The bundled service worker (`sw.js`) caches the app shell (`index.html`, `manifest.webmanifest`, `icon.svg`, scripts, and styles) so the interface loads without internet after your first visit.
3. **Browser Storage:** Downloaded AI models are persisted inside Origin Private File System (**OPFS**), **IndexedDB**, and the browser Cache API (`transformers-cache`). Avoid Incognito/Private browsing windows if you want downloaded weights and subtitle projects to stay saved between sessions.

### B. Android Application (APK v1.0.0)

* **Requirements:** Android 8.0+ (`minSdk = 26`, `targetSdk = 35`), supporting `arm64-v8a`, `armeabi-v7a`, and `x86_64` CPUs.

1. Open the **[v1.0.0 Release Page](https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.0)** on your Android device.
2. Download `linguaflow-android-debug-unsigned-release.apk` (70.56 MiB).
   * *(Optional verification)* Download `SHA256SUMS.txt` from the same release page to verify the APK checksum before installing.
3. Tap the downloaded `.apk` file. If Android prompts that your browser/file manager is not allowed to install unknown apps, tap **Settings -> Allow from this source**, return, and tap **Install**.
   * *Note:* The v1.0.0 release APK is debug-signed (`com.linguaflow.app.debug`), so Play Protect / Android may show a standard sideloading confirmation prompt.
4. **Permissions model:** LINGUAFLOW requests permissions strictly when you invoke the corresponding feature:
   * Media selection uses Android's native document picker (**Storage Access Framework**).
   * **Microphone** (`RECORD_AUDIO`) is requested only when you tap **Start Mic** in **Live Translate**.
   * **Notifications** (`POST_NOTIFICATIONS` on Android 13+) display foreground download and active translation progress.
   * **Screen / Playback Audio Consent** (`MediaProjection`) appears only when you tap **Playback Capture** (Android 10+ / API 29+).

---

## 2. Understanding Models, Languages & Profiles

AI weights are never embedded in the app install—you download only the models you need from official Hugging Face repositories, verified automatically via **SHA-256** checksums.

### A. Cataloged AI Models (21 Models, 47 Languages)

1. **Voice Activity Detection (VAD)**
   * **Silero VAD v5 (`silero-vad-v5`, MIT, ~2.2 MB):** Filters silence at 16 kHz mono so Whisper avoids generating false text on silent intervals or music-only scenes.

2. **Speech Recognition (ASR — Transcribing Spoken Audio)**
   * **Whisper Tiny Quantized ONNX (`whisper-tiny`, MIT, ~40.8 MB, ~380 MB RAM):** Fastest, ideal for Live Translate and low-RAM phones/browser tabs.
   * **Whisper Base Quantized ONNX (`whisper-base`, Apache-2.0 / MIT, ~76.9 MB, ~580 MB RAM):** Recommended daily default for movies, lectures, and podcasts.
   * **Whisper Small Quantized ONNX (`whisper-small`, MIT, ~249 MB, ~1.45 GB RAM):** Highest accuracy for noisy dialogue, accents, Hindi, Japanese, Arabic, and German (best on 8 GB+ RAM desktops/devices or WebGPU).
   * **whisper.cpp GGML Base / Small Q5_1 (`whisper-cpp-base-q5_1` ~59.7 MB, `whisper-cpp-small-q5_1` ~190 MB, MIT, Android C++ target):** Compact GGML weight packages validated by the native C++ JNI bridge.
   * **Important Android Tip:** On Android v1.0.0, active neural transcription in `OnDeviceInferenceEngine` executes **ONNX** models (`encoder_model_quantized.onnx` + `decoder_model_merged_quantized.onnx`). Always download **`Whisper Tiny (Quantized ONNX)`**, **`Whisper Base (Quantized ONNX)`**, or **`Whisper Small (Quantized ONNX)`** in the Android **Models** tab so the router executes an installed ONNX ASR session cleanly.

3. **Translation Models (NMT — Translating Transcripts)**
   * **OPUS-MT Dedicated Bilingual Models (`CC-BY-4.0`, ~106–113 MB each, ~360–380 MB RAM):** Fast, dedicated Marian models for direct pairs:
     * `de -> en`, `en -> de`
     * `en -> hi`, `hi -> en`
     * `ja -> en`, `ar -> en`, `zh -> en`, `ko -> en`, `ru -> en`
     * `fr -> en`, `en -> fr`, `es -> en`, `en -> es`
   * **M2M-100 418M (`m2m100-418m`, MIT, ~632 MB, ~1.85 GB RAM):** Broad 100-language direct many-to-many model (covers Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Urdu, Arabic, Japanese, Korean, European, and Southeast Asian pairs without pivoting through English).
   * **NLLB-200 Distilled 600M (`nllb-200-distilled-600m`, `CC-BY-NC-4.0`, ~895 MB, ~2.4 GB RAM):** Locked by default because Meta's license is **Non-Commercial**. Turn on **Allow Non-Commercial Models** in Settings to unlock NMT translation for **Telugu (`te`)**, **Sanskrit (`sa`)**, and **Cantonese (`yue`)** for personal/research tasks.
   * **Whisper Direct-to-English Fallback:** When a language lacks a commercial NMT model (for example `te -> en` or `sa -> en` while `Allow Non-Commercial Models` is off), LINGUAFLOW can route speech directly into English captions using Whisper's speech-to-English task.

### B. Hardware Quality Profiles

Configure your profile in **Settings**:

| Profile | Audio Chunking | Overlap | Recommended Device RAM | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **`FAST`** | 20 sec chunks | 1.5s (Web routing) / 2s | 2+ GB RAM | Prioritizes low latency via `Whisper Tiny` and lightweight bilingual `OPUS-MT` pairs. |
| **`BALANCED`** | 25 sec chunks | 2 sec | 4+ GB RAM | Recommended default balancing accuracy, fluency, and memory. |
| **`MAX_QUALITY`** | 30 sec chunks | 2.5s (Web routing) / 2s | 8+ GB RAM | Selects larger ASR (`Whisper Small`) and broad multilingual NMT where device RAM allows. |

### C. Language-Pair Compatibility Tiers

When evaluating a pair in **Translation Studio** or **Language Explorer**, LINGUAFLOW assigns one of five clear tiers:
* **`FULL`**: Verified ASR + commercial-safe translation model available (and ready offline once downloaded).
* **`DOWNLOAD_REQUIRED`**: Supported pair; required model(s) must be cached locally before Strict Offline execution.
* **`LIMITED`**: Works via fallback (such as Whisper direct speech-to-English) or requires non-commercial `NLLB-200` opt-in for bidirectional NMT.
* **`EXPERIMENTAL`**: Supported with known limitations on rapid/noisy speech or low-resource scripts.
* **`UNSUPPORTED`**: No valid offline model exists under current settings (for example non-English targets needing `NLLB-200` while non-commercial opt-in is disabled).

---

## 3. Web Application Manual (All 12 Modules)

Open **[https://mr-faisal-0.github.io/Linguaflow/](https://mr-faisal-0.github.io/Linguaflow/)**. On desktop, all 12 tools sit in the left sidebar under **Workspace**, **Intelligence**, and **Operations & Trust**. On mobile/narrow screens, tap the **Menu (`☰`)** button at top-left. Use the button at the bottom of the sidebar anytime to toggle between **Dark Graphite** and **Light Studio** themes.

### 1. Dashboard (`/#/`)
* **Local-First Assurance Strip:** Confirms **Private Device Execution** (or **Strict Offline Air-Gap Active** when enabled) with a link to **Privacy Audit**.
* **4 Telemetry Cards:**
  * **Installed Offline Models:** Count and exact MB/GB cached locally.
  * **Recent Projects:** Saved project count (or running job count) and subtitle database footprint.
  * **Browser Storage Available:** Live remaining quota (`navigator.storage.estimate()`) and **OPFS + IndexedDB** status.
  * **Compute Runtime:** Active accelerator (`WebGPU` or `WASM-SIMD` / `WASM`), CPU cores, and current Quality Profile.
* **Recent Translations:** Click **Edit Subtitles** to jump straight into cue editing or **Studio** to reopen in the media player.
* **Offline Pair Readiness:** Live checks (`Offline` vs `On-Demand`) for common pairs (`de->en`, `en->hi`, `hi->en`, `ja->en`, `ar->en`, `fr->en`).

### 2. Model Library (`/#/models`) — Recommended First Step
1. Search by model name, language (`German`, `Hindi`, `Japanese`), or license (`MIT`, `CC-BY-4.0`, `CC-BY-NC-4.0`).
2. Filter using **All Tasks** (`ASR`, `NMT`, `VAD`), **All Hardware Profiles** (`FAST`, `BALANCED`, `MAX_QUALITY`), or **Installed Offline Only**.
3. Inspect each card's storage size, estimated RAM (`~380 MB RAM` to `~2400 MB RAM`), quantization, and license badge. If estimated RAM exceeds ~70% of reported browser memory, a warning banner is shown.
   * Models marked **`Android APK Only`** (`whisper-cpp-base-q5_1`, `whisper-cpp-small-q5_1`) are native Android weights.
4. Click **Download (`size`)**. A background Web Worker fetches weights with HTTP `Range` resume support, verifies **SHA-256** checksums via WebCrypto, saves blobs to **OPFS** (or IndexedDB fallback), and warms Transformers.js cache (`transformers-cache`).
   * Controls during/after download: **Pause**, **Resume**, **Cancel**, **Retry Download**, and **Delete**.

### 3. Translation Studio (`/#/studio`)
Complete offline movie, video, lecture, and podcast subtitling studio:

1. **Import Media File(s):**
   * Drag and drop (or click the dropzone) to import one or more files: **`MP4`, `MKV`, `MOV`, `WEBM`, `M4V`, `AVI`, `MP3`, `WAV`, `M4A`, `AAC`, `FLAC`, `OGG`, `OPUS`**.
   * Multiple dropped files queue sequentially; click the `×` badge on any chip to remove it.
   * LINGUAFLOW reads container headers immediately and displays container format, file size, duration, and video resolution.
2. **Select Languages & Models:**
   * **Source Speech Language:** Choose the spoken language (recommended when known) or **Auto-detect**.
   * **Target Subtitle Language:** Pick your desired subtitle language.
   * **ASR Engine (Whisper)** & **Translation Model:** Leave on **Auto** or override manually (locally cached models display `✓`).
   * **Extra Track (Optional):** Optionally generate a second synchronized target-language subtitle track alongside your primary track.
3. **Check Compatibility Banner:**
   * Shows **`Ready for 100% Offline Inference`** or **`Models Will Download & Cache Locally on First Run`** with a **Pre-download (`n`)** button so you can cache weights beforehand.
4. **Process & Stream Subtitles:**
   * Click **Transcribe & Translate**.
   * Audio is decoded to 16 kHz mono PCM via Web Audio `decodeAudioData()` (with automatic fallback to `@ffmpeg/ffmpeg` WASM for **MKV** / **AC-3**; note that uncached FFmpeg WASM requires online access the first time it loads), sliced into bounded overlapping chunks with VAD silence skipping, and processed incrementally.
   * Subtitles stream live into the **Live Subtitles** panel and over the playing video chunk-by-chunk—you do not need to wait for the entire movie to finish before watching.
   * Use **Pause** or **Cancel** anytime; progress persists in IndexedDB.
5. **Using the Built-In MediaPlayer:**
   * **Transport Bar:** Play/Pause, **-5s**, **+5s**, scrubbable timeline slider, and time indicator.
   * **Volume & Speed:** Mute toggle, volume slider, playback speed (**`0.5x`, `0.75x`, `1x`, `1.25x`, `1.5x`, `2x`**).
   * **Track Switcher:** Switch live between **`Primary Subtitles (<count>)`**, any **`Extra Track`**, or **`Subtitles Off`**.
   * **Captions Appearance Popover** (click the `Captions` icon):
     * **Sync Delay:** `-5000 ms` to `+5000 ms` (`100 ms` steps)
     * **Font Size:** `14 px` to `34 px`
     * **Backdrop Opacity:** `0%` to `100%`
     * **Dual Subtitles:** Translated text stacked above preserved original transcript (`dir="auto"`)
     * **Position:** `Bottom` or `Top`
     * **Local TTS Readback:** Speaks active subtitle cues aloud locally via browser `window.speechSynthesis`
   * **Keyboard Shortcuts** *(focus the player first)*:
     * `Space` or `k` — Play / Pause
     * `ArrowLeft` or `j` — Seek back 5 seconds
     * `ArrowRight` or `l` — Seek forward 5 seconds
     * `m` — Mute / Unmute
     * `f` — Toggle Fullscreen
6. **Right Panel Tabs (`Live Subtitles` & `Chapters & Study`):**
   * **Live Subtitles:** Click any cue card to jump video/audio playback directly to that timestamp; click the **Speaker (`🔊`)** icon to speak that single cue locally.
   * **Chapters & Study:** View automatically grouped 2-minute **Timeline Chapters** (click to seek) and **Vocabulary Flashcards** extracted locally with word frequency and dual context.
7. **Export from Studio:**
   * Export **`Export SRT`**, **`Dual VTT`**, **`Dual ASS`**, or click **`Open Editor`**.

### 4. Live Translate (`/#/live`)
* **Capture Source:**
  * **Microphone:** Choose any connected mic from **Input Microphone** (labels refresh once browser permission is granted). Enables echo cancellation, noise suppression, and auto-gain control.
  * **Tab Audio:** Enabled when your browser supports `getDisplayMedia` audio sharing (primarily Chromium desktop). Make sure **"Also share tab/system audio"** is checked in the browser prompt.
* Select **Spoken Language** (`Auto-detect` supported) and **Target Translation**, then click **Start Live Translation**.
* Captures 16 kHz mono **4-second windows** gated by RMS speech energy (`0.008`), displays the live **Input Level** bar + timer, supports **Pause / Resume** and **Stop**, and lets you click **Save to History** or export **Export SRT** / **VTT** (dual mode).

### 5. Subtitle Editor (`/#/subtitles`)
* Select an existing project or click **Import SRT/VTT/ASS** (`.srt`, `.vtt`, `.ass`, `.ssa`).
* Inspect automatic reading-speed & formatting alerts: `TOO_FAST_CPS` (> 21 CPS), `LINE_TOO_LONG` (> 42 chars), `TOO_MANY_LINES` (> 2 lines), `TOO_SHORT` (< 700 ms).
* Edit **Start** / **End** timecodes, **Speaker** labels, and **Translated Subtitle Track (Editable)** while comparing against the read-only **Original Transcript**.
* Per-cue buttons: **Split** (divides cue cleanly in half), **Merge Next**, and **Delete**.
* Global toolbar: **Shift all** (`-500ms`, `-100ms`, `+100ms`, `+500ms`), **Apply Glossary**, **Filter visible cues...**, and **Find & Replace** (`Translated Track`, `Source Transcript`, or `Both Tracks`).
* Export **`SRT`**, **`Dual VTT`**, **`Dual ASS`**, or **`Source SRT`**.

### 6. Language Explorer (`/#/languages`)
* Test any **Source Language -> Target Language** combination in the **Language-Pair Compatibility Matrix** to inspect its exact tier, recommended model, and fallback path.
* Search or filter all **47 registered languages** by script, region, `RTL` badge, and tested quality badge (`VERIFIED`, `BASELINE`, `EXPERIMENTAL`).

### 7. Glossary & Translation Memory (`/#/glossary`)
* Create custom terminology rules (`Source Term` -> `Preferred Translation`) scoped globally (`*`) or to a specific language pair, with **Case sensitive** and **Protect as proper noun** (`[[LFn]]` placeholder masking during NMT).
* Click **Export JSON** (`linguaflow-glossary.json`) or **Import JSON** to back up and reuse rules.
* Monitor **Local Translation Memory** hit counts and click **Clear TM** if needed.

### 8. Processing Queue (`/#/queue`)
* Track active, queued, paused, failed, and completed jobs with active accelerator (`WebGPU`/`WASM`), processed chunks, and stage timings.
* Pause, cancel, jump to **Subtitles**, or resume/retry. *(Because media files stay local and are never uploaded, resuming a job after a page reload requires re-selecting the same media file in **Studio**.)*

### 9. Translation History (`/#/history`)
* Filter past local jobs (file translations, live sessions, imported subtitles), **Reopen** in Studio, **Edit Subtitles**, export `.srt`, or delete entries.

### 10. Privacy Center (`/#/privacy`)
* Review local-first guarantees and exact local storage footprint (Model Weights, History & Subtitles, RAM media size, Glossary & TM counts).
* Toggle **Strict Offline Mode (Air-Gap)** to block all Hugging Face network requests across AI and download workers.
* Use **Delete All Project History & Subtitles**, **Clear Translation Memory Cache**, or two-step **Wipe All Local Data & Models -> Confirm Full Wipe**.

### 11. Diagnostics (`/#/diagnostics`)
* Inspect live browser capabilities: **WebGPU**, **WASM & SIMD**, **SharedArrayBuffer (COOP/COEP)** status (static GitHub Pages hosting runs WASM single-threaded when WebGPU is inactive), **OPFS + IndexedDB**, storage quota, CPU threads, estimated RAM, and system **SpeechSynthesis** voices.
* Click **Run Local Engine Benchmark** to run live timed browser benchmarks for SRT round-trip parsing, 60s VAD chunking, glossary protection, and WebCrypto `SHA-256` hashing.
* Inspect the full **Model License Audit Inventory** table.

### 12. Settings (`/#/settings`)
* Switch **Dark Graphite** / **Light Studio** themes, select **Hardware Quality Profile**, configure default languages and preferred ASR/NMT models, toggle pipeline stages (**VAD**, **Context-Aware Segmentation**, **Glossary & Entity Protection**, **Punctuation Restoration**, **Allow Non-Commercial Models**), and customize default subtitle colors, font size, backdrop opacity, dual-language mode, and speaker labels.

---

## 4. Android Application Manual (All 12 Modules)

Navigation uses a 5-tab **Bottom Navigation Bar** (**`Home`**, **`Studio`**, **`Live`**, **`Editor`**, **`Models`**) plus the top-right **`☰` Menu (`All Sections`)** button opening the **All Studio Modules** hub.

### A. First Step on Android: Download Models (`Models` Tab)
1. Open the **`Models`** tab and search (`Whisper`, `OPUS-MT`, `M2M-100`, `MIT`).
2. Download **`Whisper Base (Quantized ONNX)`** (~76.9 MB) or **`Whisper Tiny (Quantized ONNX)`** (~40.8 MB), optionally **`Silero VAD v5`** (~2.2 MB), and your target **`OPUS-MT`** or **`M2M-100 418M`** model.
   * *Note:* Make sure at least one **ONNX** Whisper model (`Whisper Tiny`, `Base`, or `Small`) is installed, because Android `OnDeviceInferenceEngine` executes Whisper ONNX sessions (`encoder_model_quantized.onnx` + `decoder_model_merged_quantized.onnx`).
3. Downloads run via Android **WorkManager** with a foreground notification, HTTP `Range` resume via `.part` files, and `SHA-256` verification before marking **`SHA-256 Verified Offline`** in app-private `filesDir/models`.

### B. Primary Android Tabs
1. **`Home` (`DashboardScreen`):** Shows `Strict Offline Active` or `Local-First Device AI` status, active profile, installed model bytes, free storage, quick shortcuts (**Studio**, **Live Translate**, **Models**), and **Recent Local Projects**.
2. **`Studio` (`StudioScreen`):**
   * Tap **Pick Media File** to select local video/audio via Android's Storage Access Framework (`OpenDocument`).
   * Preview media in **Media3 ExoPlayer** with synchronized dual-language bottom subtitles.
   * Choose **Source** (`Auto-detect` or specific language) and **Target**. If missing models are flagged, tap **Download Required Models (`n`)**.
   * Tap **Run Local Translation** to extract 16 kHz mono PCM via `MediaExtractor` + `MediaCodec` + JNI C++ (`linguaflow_native`), run VAD + ONNX Whisper + NMT inside a `TranslationForegroundService` notification, stream cues live into Room, and tap **Export SRT** to save your `.srt` file.
3. **`Live` (`LiveTranslateScreen`):**
   * Choose **Spoken** (`Auto-detect` supported) and **Target** languages.
   * **Start Mic:** Requests `RECORD_AUDIO` permission and listens in 4-second RMS-gated 16 kHz windows via `AudioRecord`.
   * **Playback Capture (Android 10+ / API 29+):** Requests OS projection consent (`MediaProjectionManager`) to translate permitted `USAGE_MEDIA` audio from other apps. *(Apps disallowing capture or DRM-protected streams output silence by OS design.)*
   * Supports **Pause / Resume**, **Stop**, and **Save Session to History (`count`)**.
4. **`Editor` (`SubtitleEditorScreen`):**
   * Tap **Import SRT/VTT**, **Export SRT**, **VTT**, or **`-500ms` / `+500ms`** global timing offset buttons.
   * Inspect per-cue **CPS** badges (Amber when > 21 CPS, > 42 chars/line, > 2 lines, or < 700 ms; Green otherwise), read-only `Source:` lines, and live auto-saving **Translated Text** fields.

### C. All Studio Modules Hub (`☰` Menu Icon)
Tap **`☰`** -> **Open** next to:
* **Language Explorer (`47`):** Test any `From` / `To` pair compatibility and browse scripts/directions across all 47 languages.
* **Processing Queue** & **Translation History:** Inspect job progress/errors, open **Subtitles** in Editor, or **Delete** jobs.
* **Glossary & Translation Memory:** View cached TM count and add/delete custom terminology rules.
* **Settings:** Toggle **Dark Graphite Theme**, choose **Quality Profile** (`FAST`, `BALANCED`, `MAX_QUALITY`), toggle **VAD**, **Dual-Language Subtitles**, and **Allow Non-Commercial Models (NLLB-200)**.
* **Privacy Center:** Check app-private model weight storage, toggle **Strict Offline Air-Gap Mode**, or tap **Wipe All Local Models & History**.
* **Diagnostics & About:** Tap **Re-probe** to check Android API level, CPU cores, ABIs, Available/Total RAM, Free Storage, **NNAPI Eligible**, **Thermal Status** (`Nominal` / `Moderate` / `Severe`), **ONNX Runtime Android v1.20.0**, and **Native C++ JNI** status.

---

## 5. Real-World Step-by-Step Workflows

### Workflow 1: Watch a German, Japanese, or Hindi Movie 100% Offline with Dual Subtitles
1. While online: open **Model Library** (Web) or **Models** (Android) and download **`Whisper Base (Quantized ONNX)`** (or `Whisper Tiny` on lower-RAM devices) + your language model (`OPUS-MT German -> English`, `OPUS-MT Japanese -> English`, or `OPUS-MT Hindi -> English`).
2. *(Optional)* Open **Privacy Center** and enable **Strict Offline Mode**.
3. Open **Translation Studio**, pick your movie file, set **Source** = `German` / `Japanese` / `Hindi` and **Target** = `English`, and start processing.
4. Play the video as soon as the first chunks finish—subtitles appear incrementally while remaining chunks process in the background.
5. Turn on **Dual Subtitles** (Web: MediaPlayer `Captions` icon; Android: **Settings -> Dual-Language Subtitles**) to read translated subtitles alongside the original dialogue.
6. Export **`.srt`**, **Dual `.vtt`**, or **Dual `.ass`** (Web).

### Workflow 2: Preserve Proper Nouns & Handle Code-Mixed Dialogue
1. Add character/brand/domain terms in **Glossary & Translation Memory** before starting **Studio** (enable **Protect as proper noun** on Web).
2. Enable **Allow Non-Commercial Models (CC-BY-NC-4.0)** in Settings only for non-commercial personal/research projects needing Telugu, Sanskrit, or Cantonese NMT.
3. For mixed speech where bilingual `OPUS-MT` struggles, use **`M2M-100 418M`** (on devices with sufficient RAM) or Whisper direct-to-English for English targets.
4. Refine timing or enforce updated rules in **Subtitle Editor** (**Apply Glossary** / **`-500ms`** / **`+500ms`**) and export.

---

## 6. Troubleshooting & Platform Notes

* **"Route Blocked — Strict Offline Mode is active":** Temporarily disable **Strict Offline Mode** in **Privacy Center**, download the required ASR/NMT models in **Model Library**, then re-enable **Strict Offline Mode**.
* **"Blocked by commercial-safe license policy (CC-BY-NC-4.0)":** `NLLB-200 Distilled 600M` requires explicit opt-in under **Settings -> Allow Non-Commercial Models** and is restricted to non-commercial use.
* **Android Studio fails to find Whisper weights after downloading `whisper-cpp-*` GGML:** Download **`Whisper Tiny (Quantized ONNX)`**, **`Whisper Base (Quantized ONNX)`**, or **`Whisper Small (Quantized ONNX)`** in Android **Models** for on-device ONNX Runtime transcription.
* **Web `MKV` or AC-3 audio fails offline:** Native `AudioContext.decodeAudioData()` does not decode all MKV/Dolby tracks; LINGUAFLOW loads `@ffmpeg/ffmpeg` WASM on demand while online or converts best from standard `MP4`/`WEBM`/`WAV`/`MP3`.
* **Web `Tab Audio` is disabled or empty:** Only supported desktop browsers expose system/tab audio via `getDisplayMedia`; confirm **"Also share tab/system audio"** in the prompt.
* **Android `Playback Capture` records silence:** Android 10+ `AudioPlaybackCaptureConfiguration` respects app-level policies—apps disabling capture (`ALLOW_CAPTURE_BY_NONE`) or DRM streams intentionally produce silence.
* **Slow performance or out-of-memory errors:** Switch **Settings -> Quality Profile** to **`FAST`** (`Whisper Tiny` + `OPUS-MT`) and keep **VAD** enabled. Check **Diagnostics** to verify WebGPU / NNAPI status.
