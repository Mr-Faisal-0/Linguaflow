# LINGUAFLOW Architecture

## System Overview

LINGUAFLOW separates **shared pure domain logic** from **platform-specific runtime execution** across Web and Android while keeping one canonical registry of languages, models, subtitle rules, and routing policies.

```text
+-------------------------------------------------------------------+
|                      SHARED DOMAIN & REGISTRY                     |
|  packages/contracts | language-registry | subtitle-core           |
|  glossary-core | translation-routing | model-registry (JSON)      |
+------------------------+------------------------+-----------------+
                         |                        |
          Web (Browser)  |                        |  Android (Native)
                         v                        v
+----------------------------------+   +-----------------------------------+
|  React 19 + Vite + Zustand       |   |  Kotlin + Jetpack Compose + M3    |
|  IndexedDB (idb) + OPFS + Cache  |   |  Room DB + DataStore + FilesDir   |
|  Web Audio API / FFmpeg.wasm     |   |  MediaExtractor + MediaCodec      |
|  Web Workers:                    |   |  JNI C++ (liblinguaflow_native.so)|
|   - ai.worker (@hf/transformers) |   |  ONNX Runtime Android (CPU/NNAPI) |
|   - download.worker (SHA-256)    |   |  WorkManager + ForegroundService  |
|  HTML5 Studio MediaPlayer        |   |  Media3 ExoPlayer + Overlay       |
+----------------------------------+   +-----------------------------------+
```

## End-to-End Processing Pipeline

1. **Inspect:** Reads container headers (MP4, MKV, MOV, WEBM, MP3, WAV, M4A, AAC, FLAC, OGG) and stream metadata.
2. **Extract Audio:** Decodes and downmixes audio to **16 kHz mono Float32 PCM**.
3. **Chunk & VAD:** Splits PCM into bounded overlapping chunks (`20s` FAST / `25s` BALANCED / `30s` MAX_QUALITY with `2s` overlap) and runs Silero VAD / native frame-RMS gating to skip non-speech silence.
4. **ASR:** Runs multilingual Whisper inference (auto-detect or explicit source language) with timestamps, preserving the original transcript independently from translation.
5. **Segment & Translate:** Splits long cues at sentence boundaries, masks glossary terms & proper nouns, checks local Translation Memory, invokes routed NMT (`OPUS-MT`, `M2M-100`, or opt-in `NLLB-200`), restores placeholders, and refines punctuation.
6. **Stream & Persist:** Emits cues incrementally as each chunk completes so subtitles play live in Studio before the rest of the file finishes, persisting progress into IndexedDB (Web) or Room (Android).

## Optional Backend Abstraction

`BackendExecutionProvider` (`LocalFirstBackendProvider` by default) isolates persistence/sync hooks so optional future peer or self-hosted sync can plug in without ever becoming a dependency.
