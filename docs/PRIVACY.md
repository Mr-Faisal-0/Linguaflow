# Privacy & Security

## What Stays on Your Device

- Imported video/audio files (read from memory / Android `Uri` handles; never uploaded).
- Normalized 16 kHz PCM audio buffers (processed in Web Workers / Android native memory).
- Microphone and permitted playback audio streams.
- Original transcripts, translated subtitles, glossary rules, and Translation Memory (`IndexedDB` on Web, `Room` SQLite on Android).

## Network Activity

- **Zero accounts, zero analytics, zero telemetry.**
- Network requests occur **only** when you click Download in Model Library (or initialize an uncached model online), connecting directly to `huggingface.co` over HTTPS with SHA-256 verification.
- Enabling **Strict Offline Mode** in Privacy Center blocks all remote model fetches (`allowRemoteModels = false`, `local_files_only = true`).

## Data Deletion

Use **Privacy Center** on either Web or Android to clear project history, purge Translation Memory, delete individual models (and their OPFS / IndexedDB / Cache API / `filesDir/models` data), or perform a full local wipe.
