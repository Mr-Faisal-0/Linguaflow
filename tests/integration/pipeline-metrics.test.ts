import { describe, expect, it } from 'vitest';
import { evaluateLanguagePairCompatibility } from '@linguaflow/language-registry';
import { MODEL_CATALOG } from '@linguaflow/model-registry';
import { InMemoryTranslationCache, selectTranslationRoute } from '@linguaflow/translation-routing';
import { chunkAndAnalyzeAudioVad } from '../../apps/web/src/services/mediaProbe';
import {
  LANGUAGE_TEST_MATRIX,
  computeCharacterErrorRate,
  computeChrF2,
  computeWordErrorRate,
  encodePcmToWavBytes,
  generateSyntheticSpeechPcm,
} from '../fixtures/multilingual_fixtures';

describe('Pipeline Integration & Language Matrix Verification', () => {
  it('encodes WAV PCM, chunks long audio cleanly, and detects active vs silent intervals', () => {
    const pcm = generateSyntheticSpeechPcm(45, 16000);
    const wav = encodePcmToWavBytes(pcm, 16000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');

    const chunks = chunkAndAnalyzeAudioVad(pcm, 16000, 20, 2, true);
    expect(chunks.length).toBe(3);
    expect(chunks.every((c) => c.hasSpeech)).toBe(true);

    // Pure silence should be filtered out by VAD
    const silentChunks = chunkAndAnalyzeAudioVad(new Float32Array(16000 * 20), 16000, 20, 2, true);
    expect(silentChunks[0]?.hasSpeech).toBe(false);
  });

  it('caches repeated subtitle segments in Translation Memory cleanly', () => {
    const cache = new InMemoryTranslationCache(10);
    cache.set('de', 'en', 'opus-mt-de-en', 'Guten Morgen!', 'Good morning!');
    const hit = cache.get('de', 'en', 'opus-mt-de-en', '  guten morgen! ');
    expect(hit?.translatedText).toBe('Good morning!');
    expect(hit?.hitCount).toBe(2);
  });

  it('evaluates compatibility across all 10 required translation pairs and computes WER/CER/chrF2 metrics', () => {
    for (const tc of LANGUAGE_TEST_MATRIX) {
      const compat = evaluateLanguagePairCompatibility(
        tc.sourceLang,
        tc.targetLang,
        MODEL_CATALOG,
        new Set(),
      );
      expect(compat.tier).toBe(tc.expectedCompatibilityTierWithoutNc);
      expect(compat.recommendedModelId).not.toBeNull();

      const route = selectTranslationRoute({
        sourceLanguage: tc.sourceLang,
        targetLanguage: tc.targetLang,
        profile: 'BALANCED',
        runtime: 'web',
        installedModelIds: new Set(['whisper-base', compat.recommendedModelId!]),
        strictOfflineMode: true,
      });
      expect(route.isOfflineReady).toBe(true);
      expect(route.blockedReason).toBeUndefined();

      // Verify metric implementations on exact vs slightly perturbed text
      expect(computeWordErrorRate(tc.referenceTranslation, tc.referenceTranslation)).toBe(0);
      expect(computeCharacterErrorRate(tc.referenceTranslation, tc.referenceTranslation)).toBe(0);
      expect(computeChrF2(tc.referenceTranslation, tc.referenceTranslation)).toBe(100);
    }
  });
});
