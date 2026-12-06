# Build & Release Guide

## Web Deployment (GitHub Pages)

`apps/web/vite.config.ts` sets `base: '/Linguaflow/'` for production builds and `HashRouter` + `public/404.html` for clean SPA routing on GitHub Pages.

Automated deployment runs via `.github/workflows/deploy-pages.yml` on every push to `main`.

## Android APK Build & Signing

### Debug / Local Verification APK

```bash
cd apps/android
./gradlew assembleDebug
# Output: apps/android/app/build/outputs/apk/debug/app-debug.apk
```

### Signed Release APK

Release signing reads credentials securely from environment variables (never committed):

- `ANDROID_KEYSTORE_PATH`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

In GitHub Actions (`.github/workflows/release.yml`), configure repository secrets:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
If signing secrets are absent, the workflow clearly labels and publishes the debug/unsigned build instead of claiming a signed production release.
