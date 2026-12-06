import type { BackendExecutionProvider, SubtitleCue, TranslationJob } from '@linguaflow/contracts';

/**
 * Default local-first backend provider: zero external uploads, zero mandatory accounts.
 */
export class LocalFirstBackendProvider implements BackendExecutionProvider {
  readonly id = 'local-first-device';
  readonly isRemote = false;

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async syncProjectMetadata(_job: TranslationJob): Promise<void> {
    // Local-only mode persists directly to IndexedDB / OPFS.
  }
}

export interface VocabularyCard {
  id: string;
  sourceTerm: string;
  translatedContext: string;
  sourceSentence: string;
  frequency: number;
  timestampMs: number;
}

export interface ChapterSummary {
  chapterIndex: number;
  startMs: number;
  endMs: number;
  cueCount: number;
  keySnippet: string;
}

const STOP_WORDS = new Set([
  'the','and','for','with','that','this','from','have','were','they','what','when','your','about','into','there','their','would','could','should','which','while','where','been','being','also','just','more','very','some','only','then','than','them','these','those','will','aber','und','der','die','das','ein','eine','nicht','ist','sind','mit','für','auf','von','zu','den','dem','des','ich','sie','wir','ihr','aus','bei','nach','que','les','des','une','est','pour','dans','qui','avec','sur','pas','plus','los','las','con','por','para','una','como','pero',
]);

/**
 * Extracts study flashcards and key vocabulary from bilingual subtitle cues locally.
 */
export function extractVocabularyFlashcards(cues: readonly SubtitleCue[], maxCards = 18): VocabularyCard[] {
  const freq = new Map<string, { count: number; cue: SubtitleCue }>();

  for (const cue of cues) {
    const base = cue.sourceText.trim() || cue.translatedText.trim();
    const tokens = base
      .split(/[\s,.;:!?()[\]"'«»„“—–/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 4 && !/^\d+$/.test(t));

    for (const token of tokens) {
      const key = token.toLowerCase();
      if (STOP_WORDS.has(key)) continue;
      const existing = freq.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        freq.set(key, { count: 1, cue });
      }
    }
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, maxCards)
    .map(([key, item], idx) => ({
      id: `card-${idx}-${key}`,
      sourceTerm: key,
      translatedContext: item.cue.translatedText,
      sourceSentence: item.cue.sourceText || item.cue.translatedText,
      frequency: item.count,
      timestampMs: item.cue.startMs,
    }));
}

/**
 * Groups subtitle cues into time-sliced chapters for quick navigation and timeline summary.
 */
export function buildChapterSummaries(
  cues: readonly SubtitleCue[],
  chapterIntervalMs = 120_000,
): ChapterSummary[] {
  if (cues.length === 0) return [];
  const chapters: ChapterSummary[] = [];
  let currentStart = cues[0]!.startMs;
  let bucket: SubtitleCue[] = [];

  for (const cue of cues) {
    if (cue.startMs - currentStart >= chapterIntervalMs && bucket.length > 0) {
      chapters.push({
        chapterIndex: chapters.length + 1,
        startMs: bucket[0]!.startMs,
        endMs: bucket[bucket.length - 1]!.endMs,
        cueCount: bucket.length,
        keySnippet: bucket.slice(0, 2).map((c) => c.translatedText || c.sourceText).join(' '),
      });
      bucket = [];
      currentStart = cue.startMs;
    }
    bucket.push(cue);
  }

  if (bucket.length > 0) {
    chapters.push({
      chapterIndex: chapters.length + 1,
      startMs: bucket[0]!.startMs,
      endMs: bucket[bucket.length - 1]!.endMs,
      cueCount: bucket.length,
      keySnippet: bucket.slice(0, 2).map((c) => c.translatedText || c.sourceText).join(' '),
    });
  }

  return chapters;
}

/**
 * Speaks translated subtitle text locally using the browser/OS SpeechSynthesis engine.
 */
export function speakTextLocally(
  text: string,
  languageCode: string,
  voiceUri?: string,
  rate = 1.0,
): SpeechSynthesisUtterance | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return null;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = languageCode;
  utterance.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  if (voiceUri) {
    const selected = voices.find((v) => v.voiceURI === voiceUri);
    if (selected) utterance.voice = selected;
  } else {
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(languageCode.toLowerCase()));
    if (matched) utterance.voice = matched;
  }
  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function getAvailableLocalTtsVoices(languageCode?: string): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!languageCode) return voices;
  const prefix = languageCode.toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  return matching.length > 0 ? matching : voices;
}
