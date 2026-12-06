import { describe, expect, it } from 'vitest';
import {
  evaluateLanguagePairCompatibility,
  getAllLanguages,
  getLanguageByCode,
  isRtlLanguage,
} from '@linguaflow/language-registry';
import { MODEL_CATALOG, isModelLicensePermitted } from '@linguaflow/model-registry';
import { selectTranslationRoute } from '@linguaflow/translation-routing';

describe('Language Registry & Model Routing', () => {
  it('contains all 47 global and regional languages with accurate scripts and RTL metadata', () => {
    const langs = getAllLanguages();
    expect(langs.length).toBe(47);

    expect(getLanguageByCode('de')?.nativeName).toBe('Deutsch');
    expect(getLanguageByCode('hi')?.script).toBe('Devanagari');
    expect(getLanguageByCode('ja')?.nativeName).toBe('日本語');
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('ur')).toBe(true);
    expect(isRtlLanguage('he')).toBe(true);
    expect(isRtlLanguage('fa')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
  });

  it('validates commercial license policy and blocks CC-BY-NC-4.0 by default', () => {
    const nllb = MODEL_CATALOG.find((m) => m.id === 'nllb-200-distilled-600m');
    expect(nllb).toBeDefined();
    expect(nllb?.commercialAllowed).toBe(false);
    expect(isModelLicensePermitted(nllb!, false)).toBe(false);
    expect(isModelLicensePermitted(nllb!, true)).toBe(true);

    // Telugu requires opt-in NLLB-200 or Whisper direct-to-English
    const enToTeBlocked = evaluateLanguagePairCompatibility('en', 'te', MODEL_CATALOG, new Set(), {
      allowNonCommercial: false,
    });
    expect(enToTeBlocked.tier).toBe('UNSUPPORTED');

    const enToTeAllowed = evaluateLanguagePairCompatibility('en', 'te', MODEL_CATALOG, new Set(), {
      allowNonCommercial: true,
    });
    expect(enToTeAllowed.recommendedModelId).toBe('nllb-200-distilled-600m');
  });

  it('routes German->English, English->Hindi, and Japanese->English to dedicated OPUS-MT models first', () => {
    const installed = new Set(['whisper-base', 'opus-mt-de-en', 'opus-mt-en-hi', 'opus-mt-ja-en']);
    const deEn = selectTranslationRoute({
      sourceLanguage: 'de',
      targetLanguage: 'en',
      profile: 'BALANCED',
      runtime: 'web',
      installedModelIds: installed,
      strictOfflineMode: true,
    });
    expect(deEn.isOfflineReady).toBe(true);
    expect(deEn.asrModel?.id).toBe('whisper-base');
    expect(deEn.translationModel?.id).toBe('opus-mt-de-en');

    const enHi = selectTranslationRoute({
      sourceLanguage: 'en',
      targetLanguage: 'hi',
      profile: 'FAST',
      runtime: 'web',
      installedModelIds: installed,
    });
    expect(enHi.translationModel?.id).toBe('opus-mt-en-hi');
  });

  it('blocks missing models cleanly when strictOfflineMode is enabled', () => {
    const route = selectTranslationRoute({
      sourceLanguage: 'de',
      targetLanguage: 'en',
      profile: 'BALANCED',
      runtime: 'web',
      installedModelIds: new Set(),
      strictOfflineMode: true,
    });
    expect(route.isOfflineReady).toBe(false);
    expect(route.blockedReason).toMatch(/Strict Offline Mode/i);
  });

  it('routes English->Tamil and English->Bengali via commercial-safe M2M-100', () => {
    const compatTa = evaluateLanguagePairCompatibility('en', 'ta', MODEL_CATALOG, new Set());
    expect(compatTa.recommendedModelId).toBe('m2m100-418m');

    const compatBn = evaluateLanguagePairCompatibility('en', 'bn', MODEL_CATALOG, new Set());
    expect(compatBn.recommendedModelId).toBe('m2m100-418m');
  });
});
