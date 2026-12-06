# Models & License Inventory

LINGUAFLOW never embeds large model weights in source control or application binaries. Models are fetched directly from verified Hugging Face repositories and validated via SHA-256 before offline activation.

## License Policy

- **Default Commercial-Safe Mode:** Only `MIT`, `Apache-2.0`, and `CC-BY-4.0` models are enabled by default.
- **Non-Commercial Guard (`CC-BY-NC-4.0`):** `Xenova/nllb-200-distilled-600M` is blocked by default in both Web and Android routers and requires explicit user opt-in in Settings.

## Catalog Summary

| ID | Task | Repository | License | Size | Profile |
|---|---|---|---|---|---|
| `silero-vad-v5` | VAD | `onnx-community/silero-vad` | MIT | 2.2 MB | FAST |
| `whisper-tiny` | ASR | `onnx-community/whisper-tiny` | MIT | 40.8 MB | FAST |
| `whisper-base` | ASR | `onnx-community/whisper-base` | MIT / Apache-2.0 | 76.9 MB | BALANCED |
| `whisper-small` | ASR | `onnx-community/whisper-small` | MIT | 249.1 MB | MAX_QUALITY |
| `whisper-cpp-base-q5_1` | ASR (Android C++) | `ggerganov/whisper.cpp` | MIT | 59.7 MB | BALANCED |
| `whisper-cpp-small-q5_1` | ASR (Android C++) | `ggerganov/whisper.cpp` | MIT | 190.1 MB | MAX_QUALITY |
| `opus-mt-de-en`, `en-de`, `en-hi`, `hi-en`, `ja-en`, `fr-en`, `en-fr`, `es-en`, `en-es`, `ar-en`, `zh-en`, `ko-en`, `ru-en` | NMT | `Xenova/opus-mt-*` | CC-BY-4.0 | ~106–113 MB each | FAST |
| `m2m100-418m` | Multilingual NMT (100 langs) | `Xenova/m2m100_418M` | MIT | 632 MB | BALANCED |
| `nllb-200-distilled-600m` | Multilingual NMT (Opt-in) | `Xenova/nllb-200-distilled-600M` | CC-BY-NC-4.0 | 895 MB | MAX_QUALITY |

See `packages/model-registry/catalog.json` for per-file URLs and verified SHA-256 digests.
