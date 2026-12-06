# Development Guide

## Prerequisites

- **Node.js:** v22+ or v26 (tested on v26.10.0)
- **Java:** OpenJDK 21 (`JAVA_HOME` pointing to JDK 21)
- **Android SDK:** Platform 35, Build-Tools 35.0.0, NDK `28.2.13676358`, CMake `3.31.6`

## Workspace Commands

```bash
# Install workspace packages
npm install

# Validate catalog.json, compatibility.json, SHA-256 digests, and sync Android assets
npm run validate:registry

# Run model license audit
npm run audit:licenses

# Type-check all shared packages, web app, and tests
npm run typecheck

# Lint web frontend
npm run lint

# Run unit, synchronization, integration, and throughput tests
npm test

# Start local Vite dev server
npm run dev
```

## Android Development

Point `apps/android/local.properties` to your local Android SDK:

```properties
sdk.dir=/opt/homebrew/share/android-commandlinetools
```

Run Android unit tests & debug APK build:

```bash
cd apps/android
./gradlew testDebugUnitTest assembleDebug
```
