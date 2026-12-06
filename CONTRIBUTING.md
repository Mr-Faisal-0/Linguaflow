# Contributing to LINGUAFLOW

Thank you for contributing to LINGUAFLOW.

## Engineering Principles

1. **Local-first by default:** Never introduce mandatory telemetry, cloud API keys, or remote media uploads.
2. **Honest capability reporting:** Never fabricate calibrated confidence scores, benchmark numbers, or GPU acceleration flags.
3. **License hygiene:** Any addition to `packages/model-registry/catalog.json` must pass `npm run validate:registry` and `npm run audit:licenses`. Non-commercial weights must be marked `"commercialAllowed": false` and `"licenseClass": "NON_COMMERCIAL"`.
4. **No weights in Git:** Never commit `.onnx`, `.bin`, `.gguf`, `.tflite`, media files, or signing keys.

## Workflow

1. Create a feature branch from `main`.
2. Update shared contracts/packages first if modifying data schemas, then run `npm run validate:registry` to sync Android assets.
3. Verify:
   - `npm run typecheck`
   - `npm run lint`
   - `npm test`
   - `npm run build`
   - `cd apps/android && ./gradlew testDebugUnitTest assembleDebug`
4. Open a pull request with clear test verification output.
