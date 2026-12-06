# Security Policy

## Local-First Privacy Model

- User audio, video, microphone input, transcripts, subtitles, glossaries, and translation memory stay exclusively on the user's device.
- Downloaded AI weights are verified with SHA-256 digests (`WebCrypto` on Web, `MessageDigest` on Android) against `packages/model-registry/catalog.json`.
- Signing keystores, credentials, and secrets must never be committed to source control.

## Reporting a Vulnerability

Please report security issues privately by emailing `mohammedfaisalpasha@icloud.com` or opening a private GitHub Security Advisory at https://github.com/Mr-Faisal-0/Linguaflow/security/advisories.
