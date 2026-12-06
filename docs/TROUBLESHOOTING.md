# Troubleshooting

- **MKV / AC-3 audio fails in Safari or strict offline mode:** Browsers cannot natively decode certain Matroska or Dolby codecs via `AudioContext.decodeAudioData`. LINGUAFLOW automatically falls back to `@ffmpeg/ffmpeg` WASM; if Strict Offline Mode is enabled before FFmpeg core is cached, allow one online load or convert audio to MP4/WAV/MP3.
- **WebGPU shows Unavailable:** Check browser flags (`chrome://gpu`) or hardware adapter permissions. LINGUAFLOW automatically falls back to WASM SIMD and displays the true active accelerator.
- **Large models fail on mobile browsers:** Browser tabs enforce ~2–4 GB memory ceilings. Switch Quality Profile to `FAST` (`whisper-tiny` + `opus-mt-*`) in Settings or use the native Android APK.
- **System/Tab Audio unavailable in Live Translate:** Only Chromium desktop browsers expose tab/system audio via `getDisplayMedia`; use Microphone capture or imported Media Studio on unsupported platforms.
- **Android Playback Capture produces silence:** Android `AudioPlaybackCaptureConfiguration` respects source app capture policies (`ALLOW_CAPTURE_BY_NONE` or DRM-protected streams intentionally produce silence).
