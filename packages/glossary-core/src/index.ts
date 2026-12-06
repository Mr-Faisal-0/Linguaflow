import type { GlossaryDocument, GlossaryEntry } from '@linguaflow/contracts';

export interface GlossaryApplicationResult {
  text: string;
  matchedTerms: string[];
}

export interface ProtectedTextSegment {
  maskedText: string;
  placeholders: Array<{ token: string; replacement: string; sourceTerm: string }>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesLanguage(ruleLang: string, actualLang: string): boolean {
  const r = ruleLang.trim().toLowerCase();
  const a = actualLang.trim().toLowerCase();
  return r === '*' || r === a;
}

export function filterApplicableGlossaryEntries(
  entries: readonly GlossaryEntry[],
  sourceLang: string,
  targetLang: string,
): GlossaryEntry[] {
  return [...entries]
    .filter(
      (e) =>
        e.sourceTerm.trim().length > 0 &&
        e.targetTerm.trim().length > 0 &&
        matchesLanguage(e.sourceLang, sourceLang) &&
        matchesLanguage(e.targetLang, targetLang),
    )
    .sort((a, b) => b.sourceTerm.length - a.sourceTerm.length);
}

/**
 * Replaces configured glossary terms with neutral tokens before translation
 * so neural MT preserves domain terminology and proper nouns cleanly.
 */
export function protectGlossaryAndEntities(
  text: string,
  entries: readonly GlossaryEntry[],
  sourceLang: string,
  targetLang: string,
): ProtectedTextSegment {
  const applicable = filterApplicableGlossaryEntries(entries, sourceLang, targetLang);
  let maskedText = text;
  const placeholders: ProtectedTextSegment['placeholders'] = [];

  for (const entry of applicable) {
    const flags = entry.caseSensitive ? 'g' : 'gi';
    const pattern = new RegExp(`(?<!\\p{L})${escapeRegex(entry.sourceTerm)}(?!\\p{L})`, `${flags}u`);
    if (pattern.test(maskedText)) {
      const token = `[[LF${placeholders.length}]]`;
      maskedText = maskedText.replace(pattern, token);
      placeholders.push({
        token,
        replacement: entry.targetTerm,
        sourceTerm: entry.sourceTerm,
      });
    }
  }

  return { maskedText, placeholders };
}

export function restoreGlossaryPlaceholders(
  translatedText: string,
  protectedSeg: ProtectedTextSegment,
): GlossaryApplicationResult {
  let text = translatedText;
  const matchedTerms: string[] = [];

  for (const ph of protectedSeg.placeholders) {
    // Models occasionally insert spaces around bracket tokens; tolerate both exact and spaced variants
    const spacedPattern = new RegExp(
      escapeRegex(ph.token).replace(/\\\[\\\[/g, '\\[\\s*\\[').replace(/\\\]\\\]/g, '\\]\\s*\\]'),
      'gi',
    );
    if (spacedPattern.test(text)) {
      text = text.replace(spacedPattern, ph.replacement);
      matchedTerms.push(ph.sourceTerm);
    }
  }

  return { text, matchedTerms };
}

/**
 * Applies glossary replacements directly to translated text (useful when user updates
 * glossary after translation or when editing cues in Subtitle Editor).
 */
export function applyGlossaryToTranslatedText(
  text: string,
  entries: readonly GlossaryEntry[],
  sourceLang: string,
  targetLang: string,
): GlossaryApplicationResult {
  const applicable = filterApplicableGlossaryEntries(entries, sourceLang, targetLang);
  let output = text;
  const matchedTerms: string[] = [];

  for (const entry of applicable) {
    const flags = entry.caseSensitive ? 'g' : 'gi';
    const pattern = new RegExp(`(?<!\\p{L})${escapeRegex(entry.sourceTerm)}(?!\\p{L})`, `${flags}u`);
    if (pattern.test(output)) {
      output = output.replace(pattern, entry.targetTerm);
      matchedTerms.push(entry.sourceTerm);
    }
  }

  return { text: output, matchedTerms };
}

/**
 * Refines punctuation spacing, sentence capitalization, and preserves trailing punctuation
 * consistency relative to the source segment.
 */
export function refineTranslationPunctuation(
  translatedText: string,
  sourceText: string,
  targetLang: string,
): string {
  let out = translatedText
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?।。！？])/g, '$1')
    .replace(/([,.;:!?])([^\s\d"'\])])/g, '$1 $2')
    .trim();

  if (!out) return out;

  // Capitalize first Latin letter if source started uppercase or with non-Latin script
  const latinStartsLower = /^[a-z]/.test(out);
  if (latinStartsLower && targetLang !== 'ja' && targetLang !== 'zh' && targetLang !== 'ko') {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }

  // Preserve sentence-ending question/exclamation mark if NMT dropped it
  const trimmedSrc = sourceText.trim();
  const endsWithQuestion = /[?؟？]$/.test(trimmedSrc);
  const endsWithExclaim = /[!！]$/.test(trimmedSrc);
  if (endsWithQuestion && !/[?؟？.।!]$/.test(out)) {
    out = targetLang === 'ar' || targetLang === 'ur' || targetLang === 'fa' ? `${out}؟` : `${out}?`;
  } else if (endsWithExclaim && !/[!！.?।]$/.test(out)) {
    out = `${out}!`;
  }

  return out;
}

export function exportGlossaryToJson(entries: readonly GlossaryEntry[]): string {
  const doc: GlossaryDocument = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    entries: [...entries],
  };
  return JSON.stringify(doc, null, 2);
}

export function importGlossaryFromJson(raw: string): GlossaryEntry[] {
  const parsed = JSON.parse(raw) as Partial<GlossaryDocument> | GlossaryEntry[];
  const list = Array.isArray(parsed) ? parsed : parsed.entries;
  if (!Array.isArray(list)) {
    throw new Error('Invalid glossary JSON format: expected an entries array.');
  }
  const now = Date.now();
  return list
    .filter((item) => item && typeof item.sourceTerm === 'string' && typeof item.targetTerm === 'string')
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id ? item.id : `gloss-${now}-${idx}`,
      sourceTerm: item.sourceTerm.trim(),
      targetTerm: item.targetTerm.trim(),
      sourceLang: typeof item.sourceLang === 'string' && item.sourceLang ? item.sourceLang : '*',
      targetLang: typeof item.targetLang === 'string' && item.targetLang ? item.targetLang : '*',
      caseSensitive: Boolean(item.caseSensitive),
      isProperNoun: Boolean(item.isProperNoun),
      notes: typeof item.notes === 'string' ? item.notes : undefined,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
    }));
}
