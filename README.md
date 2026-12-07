# LINGUAFLOW

**Your Media. Your Language. Your Device.**

LINGUAFLOW is an open-source, privacy-first, local AI media translation and multilingual accessibility studio for **Web** and **Android**. Import movies, lectures, podcasts, or live audio; transcribe speech, translate into your preferred language, edit synchronized dual-language subtitles, and export SRT, WebVTT, or ASS/SSA tracks—without mandatory cloud APIs, user accounts, or media uploads.

- **Web Studio (GitHub Pages):** https://mr-faisal-0.github.io/Linguaflow/
- **Android APK Releases (v1.0.1):** https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.1
- **Complete Step-by-Step User Manual (Web & Android):** [docs/USER_MANUAL.md](docs/USER_MANUAL.md)

---

## How to Use LINGUAFLOW (Quick User Guide)

> **New to LINGUAFLOW?** Read the full, screen-by-screen **[Complete User Manual (Web & Android)](docs/USER_MANUAL.md)** for every feature, keyboard shortcut, model guide, and troubleshooting tip.

### Option A: Use on Website (Desktop, Tablet & Mobile Browsers)
1. Open **[https://mr-faisal-0.github.io/Linguaflow/](https://mr-faisal-0.github.io/Linguaflow/)** *(optionally click **Install App / Add to Home Screen** to install as an offline PWA)*.
2. Go to **Model Library** and download **`Whisper Base (Quantized ONNX)`** (or **`Whisper Tiny`** on low-RAM devices) plus the translation model for your language pair (e.g., `OPUS-MT German → English`, `OPUS-MT Hindi → English`, or `M2M-100 418M`).
3. Open **Translation Studio**, drop any local video/audio file (`MP4`, `MKV`, `MOV`, `WEBM`, `MP3`, `WAV`, etc.), pick **Source** & **Target** languages, and click **Transcribe & Translate**. Subtitles stream live over the built-in player as chunks finish.
4. *(Optional)* Use **Live Translate** for real-time microphone or desktop tab-audio captions, **Subtitle Editor** (`SRT` / `Dual VTT` / `Dual ASS` export & CPS checks), **Glossary & TM** for custom terminology, and **Privacy Center -> Strict Offline Mode** for air-gapped execution.

### Option B: Use on Android (`Android 8.0+`, API 26+)
1. Download **`linguaflow-android-debug-unsigned-release.apk`** from **[Releases v1.0.1](https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.1)** and install it *(enable "Install unknown apps" when prompted)*.
2. Open the **`Models`** tab and download an ONNX Whisper model (**`Whisper Base (Quantized ONNX)`** or **`Whisper Tiny (Quantized ONNX)`**) plus your **`OPUS-MT`** or **`M2M-100 418M`** translation model.
3. Open **`Studio`**, tap **Pick Media File**, choose **Source** & **Target** languages, and tap **Run Local Translation** to watch with Media3 ExoPlayer dual subtitles and **Export SRT**.
4. Use **`Live`** for real-time Microphone or Android 10+ permitted **Playback Capture**, **`Editor`** for timing shifts & `.srt`/`.vtt` export, and the top-right **`☰` Menu** for Language Explorer, Glossary, Settings, Privacy Center, and Diagnostics.

---

## Core Capabilities

- **Local-First End-to-End Pipeline:** Container inspection -> 16 kHz mono PCM audio extraction (`Web Audio API` / `FFmpeg.wasm` on Web; `MediaExtractor` + `MediaCodec` + JNI C++ normalization on Android) -> bounded chunking & VAD (`Silero VAD v5` / native frame-RMS VAD) -> multilingual ASR (`Whisper` ONNX / `whisper.cpp` GGML) -> context-aware NMT (`OPUS-MT`, `M2M-100`, opt-in `NLLB-200`) -> glossary protection -> synchronized subtitles.
- **47 Global & Regional Languages:** Latin, Devanagari, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Gurmukhi, Arabic/Persian/Urdu (RTL), Hebrew (RTL), Cyrillic, Greek, Japanese Kanji/Kana, Korean Hangul, Chinese Hanzi, Thai, and more with transparent pair-compatibility badges (`FULL`, `LIMITED`, `EXPERIMENTAL`, `DOWNLOAD_REQUIRED`, `UNSUPPORTED`).
- **Full Subtitle Studio & Media Player:** Synchronized video/audio playback (HTML5 Studio Player on Web, Media3 ExoPlayer on Android), dual-language overlay, offset delay tuning, font/color/backdrop controls, inline cue editing, merge/split, search & replace, CPS & line-length diagnostics, and SRT / WebVTT / ASS export.
- **Model Library & License Audit:** Download open weights directly from Hugging Face with pause/resume, HTTP `Range` support, and `SHA-256` integrity verification. Non-commercial models (`NLLB-200`, `CC-BY-NC-4.0`) are disabled by default and require explicit user opt-in.
- **Live Translate:** Real-time browser microphone + optional tab audio (where permitted) and Android `AudioRecord` + Android 10+ `AudioPlaybackCaptureConfiguration` (for apps allowing capture).
- **Privacy Center:** Strict Offline Mode (air-gapped execution from OPFS / IndexedDB / Cache API / Room), byte-level local footprint audit, and one-click local data wipe.

---

## Monorepo Architecture

```text
Linguaflow/
├── packages/
│   ├── contracts/             # Shared domain, job, subtitle, hardware & error contracts
│   ├── language-registry/     # 47 languages, scripts, RTL metadata & compatibility matrix
│   ├── subtitle-core/         # Unicode-safe SRT, VTT, ASS parsers, serializers & sync
│   ├── glossary-core/         # Terminology rules, entity masking & punctuation refinement
│   ├── translation-routing/   # Profile-aware (FAST/BALANCED/MAX) router, license policy & TM
│   └── model-registry/        # Single-source catalog.json, compatibility.json & SHA-256 digests
├── apps/
│   ├── web/                   # React 19 + Vite + Tailwind + Web Workers + @huggingface/transformers
│   └── android/               # Kotlin + Jetpack Compose + Media3 + Room + WorkManager + ONNX Runtime + C++ JNI
├── scripts/                   # Registry validation, license audit & Android asset sync
├── tests/                     # Unit, synchronization, integration & throughput benchmarks (Vitest)
└── docs/                      # Complete User Manual, architecture, models, privacy & guides
```

---

## Developer Quick Start

### Web Application

```bash
npm install
npm run validate:registry
npm run audit:licenses
npm run typecheck
npm test
npm run dev
```

Build for GitHub Pages production:

```bash
npm run build
```

### Android Application

Requires JDK 21 and Android SDK 35 + NDK `28.2.13676358` + CMake `3.31.6`.

```bash
cd apps/android
./gradlew testDebugUnitTest assembleDebug
```

See [docs/BUILD_AND_RELEASE.md](docs/BUILD_AND_RELEASE.md) for signed release builds and GitHub Releases setup.

---

## Documentation

- **[Complete User Manual (Web & Android)](docs/USER_MANUAL.md)** — Full step-by-step guide to every screen, feature, setting, and shortcut
- [Architecture Guide](docs/ARCHITECTURE.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Models & License Inventory](docs/MODELS_AND_LICENSES.md)
- [Supported Languages Matrix](docs/SUPPORTED_LANGUAGES.md)
- [Privacy & Security Architecture](docs/PRIVACY.md)
- [Build & Release Guide](docs/BUILD_AND_RELEASE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## License

Application source code is licensed under the [MIT License](LICENSE). Third-party open-weight models downloaded at runtime carry their own upstream licenses (`MIT`, `Apache-2.0`, `CC-BY-4.0`, or opt-in `CC-BY-NC-4.0`).
