# LINGUAFLOW

**Your Media. Your Language. Your Device.**

LINGUAFLOW is an open-source, privacy-first, local AI media translation and multilingual accessibility studio for **Web** and **Android**. Import movies, lectures, podcasts, or live audio; transcribe speech, translate into your preferred language, edit synchronized dual-language subtitles, and export SRT, WebVTT, or ASS/SSA tracks—without mandatory cloud APIs, user accounts, or media uploads.

- **Web Studio (GitHub Pages):** https://mr-faisal-0.github.io/Linguaflow/
- **Android APK Releases:** https://github.com/Mr-Faisal-0/Linguaflow/releases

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
└── docs/                      # Architecture, development, model licenses, privacy & release guides
```

---

## Quick Start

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

- [Architecture Guide](docs/ARCHITECTURE.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Models & License Inventory](docs/MODELS_AND_LICENSES.md)
- [Supported Languages Matrix](docs/SUPPORTED_LANGUAGES.md)
- [Privacy & Security Architecture](docs/PRIVACY.md)
- [Build & Release Guide](docs/BUILD_AND_RELEASE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## License

Application source code is licensed under the [MIT License](LICENSE). Third-party open-weight models downloaded at runtime carry their own upstream licenses (`MIT`, `Apache-2.0`, `CC-BY-4.0`, or opt-in `CC-BY-NC-4.0`).
