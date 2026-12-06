import type { LanguagePairCompatibility } from '@linguaflow/contracts';

export interface LanguagePairTestCase {
  pairId: string;
  sourceLang: string;
  targetLang: string;
  sourceSample: string;
  referenceTranslation: string;
  expectedCompatibilityTierWithoutNc: LanguagePairCompatibility['tier'];
}

export const LANGUAGE_TEST_MATRIX: readonly LanguagePairTestCase[] = [
  {
    pairId: 'de-en',
    sourceLang: 'de',
    targetLang: 'en',
    sourceSample: 'Guten Abend, wir treffen uns morgen am Hauptbahnhof in München.',
    referenceTranslation: 'Good evening, we are meeting tomorrow at the main station in Munich.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'en-hi',
    sourceLang: 'en',
    targetLang: 'hi',
    sourceSample: 'Please turn on the translated subtitles before the film starts.',
    referenceTranslation: 'कृपया फिल्म शुरू होने से पहले अनुवादित उपशीर्षक चालू करें।',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'hi-en',
    sourceLang: 'hi',
    targetLang: 'en',
    sourceSample: 'यह पूरी प्रक्रिया आपके अपने डिवाइस पर बिना इंटरनेट के चलती है।',
    referenceTranslation: 'This entire process runs on your own device without internet.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'ja-en',
    sourceLang: 'ja',
    targetLang: 'en',
    sourceSample: '次の駅で降りて、右側の出口に向かってください。',
    referenceTranslation: 'Please get off at the next station and head toward the exit on the right.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'fr-en',
    sourceLang: 'fr',
    targetLang: 'en',
    sourceSample: 'Le film commence dans cinq minutes dans la grande salle.',
    referenceTranslation: 'The film starts in five minutes in the main hall.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'es-en',
    sourceLang: 'es',
    targetLang: 'en',
    sourceSample: 'Podemos exportar los subtítulos en formato SRT o WebVTT.',
    referenceTranslation: 'We can export the subtitles in SRT or WebVTT format.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'ar-en',
    sourceLang: 'ar',
    targetLang: 'en',
    sourceSample: 'مرحباً بكم في الاستوديو المحلي للترجمة الفورية.',
    referenceTranslation: 'Welcome to the local studio for instant translation.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'zh-en',
    sourceLang: 'zh',
    targetLang: 'en',
    sourceSample: '所有媒体文件都在您的本地设备上安全处理。',
    referenceTranslation: 'All media files are safely processed on your local device.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'en-ta',
    sourceLang: 'en',
    targetLang: 'ta',
    sourceSample: 'Subtitles are ready for offline playback.',
    referenceTranslation: 'ஆஃப்லைன் இயக்கத்திற்கு துணைத்தலைப்புகள் தயாராக உள்ளன.',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
  {
    pairId: 'en-bn',
    sourceLang: 'en',
    targetLang: 'bn',
    sourceSample: 'Audio extraction completed successfully.',
    referenceTranslation: 'অডিও নিষ্কাশন সফলভাবে সম্পন্ন হয়েছে।',
    expectedCompatibilityTierWithoutNc: 'DOWNLOAD_REQUIRED',
  },
];

/**
 * Generates deterministic 16 kHz mono Float32 PCM audio containing alternating
 * active speech-band tones and silence intervals, plus WAV RIFF encoding helper.
 */
export function generateSyntheticSpeechPcm(durationSec: number, sampleRate = 16000): Float32Array {
  const total = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const secMod = t % 4;
    // 0..2.5s active harmonic signal, 2.5..4s silence
    if (secMod < 2.5) {
      pcm[i] = 0.22 * Math.sin(2 * Math.PI * 220 * t) + 0.1 * Math.sin(2 * Math.PI * 440 * t);
    } else {
      pcm[i] = 0;
    }
  }
  return pcm;
}

export function encodePcmToWavBytes(pcm: Float32Array, sampleRate = 16000): Uint8Array {
  const dataSize = pcm.length * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

function levenshtein<T>(a: readonly T[], b: readonly T[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i]![0] = i;
  for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[a.length]![b.length]!;
}

export function computeWordErrorRate(reference: string, hypothesis: string): number {
  const refWords = reference.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hypWords = hypothesis.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (refWords.length === 0) return hypWords.length === 0 ? 0 : 1;
  return Number((levenshtein(refWords, hypWords) / refWords.length).toFixed(4));
}

export function computeCharacterErrorRate(reference: string, hypothesis: string): number {
  const refChars = Array.from(reference.trim());
  const hypChars = Array.from(hypothesis.trim());
  if (refChars.length === 0) return hypChars.length === 0 ? 0 : 1;
  return Number((levenshtein(refChars, hypChars) / refChars.length).toFixed(4));
}

export function computeChrF2(reference: string, hypothesis: string, maxOrder = 6, beta = 2): number {
  const ref = reference.replace(/\s+/g, ' ').trim();
  const hyp = hypothesis.replace(/\s+/g, ' ').trim();
  if (!ref || !hyp) return 0;

  let precisionSum = 0;
  let recallSum = 0;
  let orders = 0;

  for (let n = 1; n <= maxOrder; n++) {
    const refChars = Array.from(ref);
    const hypChars = Array.from(hyp);
    if (refChars.length < n || hypChars.length < n) continue;

    const countNgrams = (chars: string[]) => {
      const map = new Map<string, number>();
      for (let i = 0; i <= chars.length - n; i++) {
        const gram = chars.slice(i, i + n).join('');
        map.set(gram, (map.get(gram) ?? 0) + 1);
      }
      return map;
    };

    const refMap = countNgrams(refChars);
    const hypMap = countNgrams(hypChars);
    let matches = 0;
    let hypTotal = 0;
    let refTotal = 0;

    for (const v of hypMap.values()) hypTotal += v;
    for (const v of refMap.values()) refTotal += v;
    for (const [k, v] of hypMap.entries()) {
      matches += Math.min(v, refMap.get(k) ?? 0);
    }

    if (hypTotal > 0 && refTotal > 0) {
      precisionSum += matches / hypTotal;
      recallSum += matches / refTotal;
      orders += 1;
    }
  }

  if (orders === 0) return 0;
  const p = precisionSum / orders;
  const r = recallSum / orders;
  if (p + r === 0) return 0;
  const betaSq = beta * beta;
  return Number((((1 + betaSq) * p * r) / (betaSq * p + r) * 100).toFixed(2));
}
