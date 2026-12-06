# Supported Languages

LINGUAFLOW registers **47 languages** across global and regional scripts (`packages/language-registry/src/index.ts`), tracking ASR, NMT, RTL direction, and tested quality honestly.

## Highlights

- **Verified Bilingual Pairs (`OPUS-MT`, CC-BY-4.0):** `de->en`, `en->de`, `en->hi`, `hi->en`, `ja->en`, `fr->en`, `en->fr`, `es->en`, `en->es`, `ar->en`, `zh->en`, `ko->en`, `ru->en`.
- **100-Language Commercial Fallback (`M2M-100 418M`, MIT):** Direct many-to-many coverage including Bengali (`bn`), Tamil (`ta`), Marathi (`mr`), Gujarati (`gu`), Kannada (`kn`), Malayalam (`ml`), Punjabi (`pa`), Urdu (`ur`), Persian (`fa`), Hebrew (`he`), Turkish (`tr`), Ukrainian (`uk`), Polish (`pl`), Dutch (`nl`), Italian (`it`), Portuguese (`pt`), Thai (`th`), Vietnamese (`vi`), Indonesian (`id`), Malay (`ms`), Filipino (`tl`), and Swahili (`sw`).
- **Explicit Gaps & Opt-In Languages:**
  - **Telugu (`te`), Sanskrit (`sa`), Cantonese (`yue`):** Supported by Whisper ASR (`yue` maps to `zh` in Tiny/Base) and Whisper direct-to-English speech translation. Neural text-to-text NMT for these languages requires opting into **NLLB-200 Distilled 600M (`CC-BY-NC-4.0`)** in Settings.

## RTL Support

Arabic (`ar`), Urdu (`ur`), Persian (`fa`), and Hebrew (`he`) carry `direction: "rtl"` metadata, render with `dir="auto"` / `unicode-bidi` in overlays and editors, and preserve RTL punctuation during refinement.
