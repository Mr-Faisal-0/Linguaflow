import type {
  SubtitleCue,
  SubtitleFormat,
  SubtitleLineDiagnostic,
} from '@linguaflow/contracts';

export interface SubtitleTimingRules {
  maxCharsPerLine: number;
  maxLinesPerCue: number;
  maxCharsPerSecond: number;
  minCueDurationMs: number;
  maxCueDurationMs: number;
  minGapMs: number;
}

export const DEFAULT_SUBTITLE_TIMING_RULES: SubtitleTimingRules = {
  maxCharsPerLine: 42,
  maxLinesPerCue: 2,
  maxCharsPerSecond: 21,
  minCueDurationMs: 700,
  maxCueDurationMs: 7000,
  minGapMs: 40,
};

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)},${pad3(millis)}`;
}

export function formatVttTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}.${pad3(millis)}`;
}

export function formatAssTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${hours}:${pad2(minutes)}:${pad2(seconds)}.${pad2(centis)}`;
}

export function parseTimestampToMs(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 2) {
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (Number.isNaN(minutes) || Number.isNaN(seconds)) {
      throw new Error(`Invalid timestamp: "${raw}"`);
    }
    return Math.round((minutes * 60 + seconds) * 1000);
  }
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);
    const seconds = Number(parts[2]);
    if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) {
      throw new Error(`Invalid timestamp: "${raw}"`);
    }
    return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
  }
  throw new Error(`Unsupported timestamp format: "${raw}"`);
}

function makeCueId(index: number, startMs: number): string {
  return `cue-${index}-${startMs}`;
}

export function normalizeCueIndices(cues: readonly SubtitleCue[]): SubtitleCue[] {
  return [...cues]
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
    .map((cue, idx) => ({
      ...cue,
      index: idx + 1,
      startMs: Math.max(0, Math.round(cue.startMs)),
      endMs: Math.max(Math.round(cue.startMs) + 100, Math.round(cue.endMs)),
    }));
}

export function parseSrt(content: string, asTranslated = true): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    let timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx] ?? '';
    const match = timingLine.match(/(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})/);
    if (!match?.[1] || !match?.[2]) continue;

    const startMs = parseTimestampToMs(match[1]);
    const endMs = Math.max(startMs + 50, parseTimestampToMs(match[2]));
    const textLines = lines.slice(timingLineIdx + 1).join('\n').trim();
    const idx = cues.length + 1;

    cues.push({
      id: makeCueId(idx, startMs),
      index: idx,
      startMs,
      endMs,
      sourceText: asTranslated ? '' : textLines,
      translatedText: asTranslated ? textLines : '',
      confidence: null,
    });
  }

  return normalizeCueIndices(cues);
}

export function parseVtt(content: string, asTranslated = true): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const cues: SubtitleCue[] = [];

  let i = 0;
  // Skip WEBVTT header and metadata blocks
  if (lines[0]?.trim().startsWith('WEBVTT')) {
    i = 1;
    while (i < lines.length && lines[i]?.trim() !== '') {
      i += 1;
    }
  }

  while (i < lines.length) {
    const line = lines[i]?.trim() ?? '';
    if (!line || line.startsWith('NOTE') || line.startsWith('STYLE') || line.startsWith('REGION')) {
      while (i < lines.length && (lines[i]?.trim() ?? '') !== '') {
        i += 1;
      }
      i += 1;
      continue;
    }

    let timingLine = line;
    if (!timingLine.includes('-->') && i + 1 < lines.length && (lines[i + 1]?.includes('-->') ?? false)) {
      i += 1;
      timingLine = lines[i]?.trim() ?? '';
    }

    const match = timingLine.match(/(\d{1,2}:?\d{2}:\d{2}\.\d{1,3}|\d{1,2}:\d{2}\.\d{1,3})\s*-->\s*(\d{1,2}:?\d{2}:\d{2}\.\d{1,3}|\d{1,2}:\d{2}\.\d{1,3})/);
    if (!match?.[1] || !match?.[2]) {
      i += 1;
      continue;
    }

    const startMs = parseTimestampToMs(match[1]);
    const endMs = Math.max(startMs + 50, parseTimestampToMs(match[2]));
    i += 1;
    const textBuffer: string[] = [];
    while (i < lines.length && (lines[i]?.trim() ?? '') !== '') {
      textBuffer.push(lines[i] ?? '');
      i += 1;
    }
    const text = textBuffer.join('\n').trim();
    const idx = cues.length + 1;

    cues.push({
      id: makeCueId(idx, startMs),
      index: idx,
      startMs,
      endMs,
      sourceText: asTranslated ? '' : text,
      translatedText: asTranslated ? text : '',
      confidence: null,
    });
    i += 1;
  }

  return normalizeCueIndices(cues);
}

function stripAssOverrideTags(raw: string): string {
  return raw
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/gi, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

export function parseAss(content: string, asTranslated = true): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const cues: SubtitleCue[] = [];
  let inEvents = false;
  let formatColumns: string[] = ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR', 'MarginV', 'Effect', 'Text'];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('[')) {
      inEvents = line.toLowerCase() === '[events]';
      continue;
    }
    if (!inEvents) continue;

    if (line.toLowerCase().startsWith('format:')) {
      formatColumns = line
        .slice(7)
        .split(',')
        .map((c) => c.trim());
      continue;
    }

    if (line.toLowerCase().startsWith('dialogue:')) {
      const payload = line.slice(9).trimStart();
      const parts = payload.split(',');
      const textIdx = formatColumns.findIndex((c) => c.toLowerCase() === 'text');
      const startIdx = formatColumns.findIndex((c) => c.toLowerCase() === 'start');
      const endIdx = formatColumns.findIndex((c) => c.toLowerCase() === 'end');
      const nameIdx = formatColumns.findIndex((c) => c.toLowerCase() === 'name');

      if (textIdx === -1 || startIdx === -1 || endIdx === -1 || parts.length <= textIdx) continue;

      const startRaw = parts[startIdx]?.trim() ?? '';
      const endRaw = parts[endIdx]?.trim() ?? '';
      const speakerRaw = nameIdx >= 0 ? parts[nameIdx]?.trim() : undefined;
      const textRaw = parts.slice(textIdx).join(',');

      try {
        const startMs = parseTimestampToMs(startRaw);
        const endMs = Math.max(startMs + 50, parseTimestampToMs(endRaw));
        const text = stripAssOverrideTags(textRaw);
        const idx = cues.length + 1;
        cues.push({
          id: makeCueId(idx, startMs),
          index: idx,
          startMs,
          endMs,
          sourceText: asTranslated ? '' : text,
          translatedText: asTranslated ? text : '',
          speaker: speakerRaw || undefined,
          confidence: null,
        });
      } catch {
        // Ignore malformed dialogue timing lines
      }
    }
  }

  return normalizeCueIndices(cues);
}

export function parseSubtitles(
  content: string,
  format: SubtitleFormat,
  asTranslated = true,
): SubtitleCue[] {
  switch (format) {
    case 'srt':
      return parseSrt(content, asTranslated);
    case 'vtt':
      return parseVtt(content, asTranslated);
    case 'ass':
      return parseAss(content, asTranslated);
  }
}

export interface SubtitleSerializeOptions {
  mode: 'translated' | 'source' | 'dual';
  includeSpeakerLabels?: boolean;
  title?: string;
}

function getCueExportText(cue: SubtitleCue, options: SubtitleSerializeOptions): string {
  const speakerPrefix = options.includeSpeakerLabels && cue.speaker ? `[${cue.speaker}] ` : '';
  const src = cue.sourceText.trim();
  const tgt = cue.translatedText.trim();

  if (options.mode === 'source') {
    return `${speakerPrefix}${src || tgt}`.trim();
  }
  if (options.mode === 'dual') {
    if (tgt && src && tgt !== src) {
      return `${speakerPrefix}${tgt}\n${src}`;
    }
    return `${speakerPrefix}${tgt || src}`.trim();
  }
  return `${speakerPrefix}${tgt || src}`.trim();
}

export function serializeToSrt(
  cues: readonly SubtitleCue[],
  options: SubtitleSerializeOptions = { mode: 'translated' },
): string {
  const ordered = normalizeCueIndices(cues);
  return ordered
    .map((cue, idx) => {
      const text = getCueExportText(cue, options);
      return `${idx + 1}\n${formatSrtTimestamp(cue.startMs)} --> ${formatSrtTimestamp(cue.endMs)}\n${text}`;
    })
    .join('\n\n')
    .concat(ordered.length ? '\n' : '');
}

export function serializeToVtt(
  cues: readonly SubtitleCue[],
  options: SubtitleSerializeOptions = { mode: 'translated' },
): string {
  const ordered = normalizeCueIndices(cues);
  const body = ordered
    .map((cue, idx) => {
      const text = getCueExportText(cue, options);
      return `${idx + 1}\n${formatVttTimestamp(cue.startMs)} --> ${formatVttTimestamp(cue.endMs)}\n${text}`;
    })
    .join('\n\n');

  return `WEBVTT\n\n${body}${ordered.length ? '\n' : ''}`;
}

export function serializeToAss(
  cues: readonly SubtitleCue[],
  options: SubtitleSerializeOptions = { mode: 'translated' },
): string {
  const ordered = normalizeCueIndices(cues);
  const title = (options.title || 'LINGUAFLOW Subtitles').replace(/[\r\n]/g, ' ');
  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'YCbCr Matrix: TV.709',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Default,Inter,52,&H00FFFFFF,&H000088EF,&H0010141A,&H800A0D12,0,0,0,0,100,100,0,0,1,2.2,1.2,2,60,60,54,1',
    'Style: Secondary,Inter,40,&H00B8C4D4,&H000088EF,&H0010141A,&H800A0D12,0,0,0,0,100,100,0,0,1,1.8,0.8,2,60,60,115,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const lines: string[] = [];
  for (const cue of ordered) {
    const start = formatAssTimestamp(cue.startMs);
    const end = formatAssTimestamp(cue.endMs);
    const speaker = (cue.speaker || '').replace(/,/g, ' ');
    const src = cue.sourceText.trim().replace(/\n/g, '\\N');
    const tgt = cue.translatedText.trim().replace(/\n/g, '\\N');

    if (options.mode === 'dual' && tgt && src && tgt !== src) {
      lines.push(`Dialogue: 0,${start},${end},Default,${speaker},0,0,0,,${tgt}`);
      lines.push(`Dialogue: 1,${start},${end},Secondary,${speaker},0,0,0,,${src}`);
    } else {
      const text = getCueExportText(cue, options).replace(/\n/g, '\\N');
      lines.push(`Dialogue: 0,${start},${end},Default,${speaker},0,0,0,,${text}`);
    }
  }

  return `${header.join('\n')}\n${lines.join('\n')}\n`;
}

export function serializeSubtitles(
  cues: readonly SubtitleCue[],
  format: SubtitleFormat,
  options: SubtitleSerializeOptions = { mode: 'translated' },
): string {
  switch (format) {
    case 'srt':
      return serializeToSrt(cues, options);
    case 'vtt':
      return serializeToVtt(cues, options);
    case 'ass':
      return serializeToAss(cues, options);
  }
}

export function shiftCuesOffset(cues: readonly SubtitleCue[], deltaMs: number): SubtitleCue[] {
  return normalizeCueIndices(
    cues.map((cue) => {
      const startMs = Math.max(0, cue.startMs + deltaMs);
      const duration = Math.max(100, cue.endMs - cue.startMs);
      return {
        ...cue,
        startMs,
        endMs: startMs + duration,
      };
    }),
  );
}

export function mergeAdjacentCues(
  cues: readonly SubtitleCue[],
  firstCueId: string,
  secondCueId: string,
): SubtitleCue[] {
  const ordered = normalizeCueIndices(cues);
  const idxA = ordered.findIndex((c) => c.id === firstCueId);
  const idxB = ordered.findIndex((c) => c.id === secondCueId);
  if (idxA === -1 || idxB === -1 || idxA === idxB) return ordered;

  const first = ordered[Math.min(idxA, idxB)]!;
  const second = ordered[Math.max(idxA, idxB)]!;

  const merged: SubtitleCue = {
    ...first,
    startMs: Math.min(first.startMs, second.startMs),
    endMs: Math.max(first.endMs, second.endMs),
    sourceText: [first.sourceText.trim(), second.sourceText.trim()].filter(Boolean).join(' '),
    translatedText: [first.translatedText.trim(), second.translatedText.trim()].filter(Boolean).join(' '),
    confidence:
      first.confidence !== null && second.confidence !== null
        ? (first.confidence + second.confidence) / 2
        : null,
  };

  const result = ordered.filter((c) => c.id !== first.id && c.id !== second.id);
  result.push(merged);
  return normalizeCueIndices(result);
}

function splitTextBalanced(text: string): [string, string] {
  const trimmed = text.trim();
  if (!trimmed) return ['', ''];
  const words = trimmed.split(/\s+/);
  if (words.length <= 1) {
    const mid = Math.ceil(trimmed.length / 2);
    return [trimmed.slice(0, mid), trimmed.slice(mid)];
  }
  const midWord = Math.ceil(words.length / 2);
  return [words.slice(0, midWord).join(' '), words.slice(midWord).join(' ')];
}

export function splitCue(cues: readonly SubtitleCue[], cueId: string): SubtitleCue[] {
  const ordered = normalizeCueIndices(cues);
  const target = ordered.find((c) => c.id === cueId);
  if (!target || target.endMs - target.startMs < 300) return ordered;

  const midMs = Math.round((target.startMs + target.endMs) / 2);
  const [srcLeft, srcRight] = splitTextBalanced(target.sourceText);
  const [tgtLeft, tgtRight] = splitTextBalanced(target.translatedText);

  const left: SubtitleCue = {
    ...target,
    id: `${target.id}-a`,
    endMs: midMs - 20,
    sourceText: srcLeft,
    translatedText: tgtLeft,
  };

  const right: SubtitleCue = {
    ...target,
    id: `${target.id}-b`,
    startMs: midMs + 20,
    sourceText: srcRight,
    translatedText: tgtRight,
  };

  const next = ordered.flatMap((c) => (c.id === cueId ? [left, right] : [c]));
  return normalizeCueIndices(next);
}

export function searchAndReplaceCues(
  cues: readonly SubtitleCue[],
  query: string,
  replacement: string,
  options: { field: 'translatedText' | 'sourceText' | 'both'; caseSensitive?: boolean },
): { cues: SubtitleCue[]; replacements: number } {
  if (!query) return { cues: [...cues], replacements: 0 };
  const flags = options.caseSensitive ? 'g' : 'gi';
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, flags);
  let replacements = 0;

  const updated = cues.map((cue) => {
    const next = { ...cue };
    if (options.field === 'translatedText' || options.field === 'both') {
      const matches = cue.translatedText.match(regex);
      if (matches) replacements += matches.length;
      next.translatedText = cue.translatedText.replace(regex, replacement);
    }
    if (options.field === 'sourceText' || options.field === 'both') {
      const matches = cue.sourceText.match(regex);
      if (matches) replacements += matches.length;
      next.sourceText = cue.sourceText.replace(regex, replacement);
    }
    return next;
  });

  return { cues: updated, replacements };
}

export function analyzeSubtitleDiagnostics(
  cues: readonly SubtitleCue[],
  rules: SubtitleTimingRules = DEFAULT_SUBTITLE_TIMING_RULES,
): SubtitleLineDiagnostic[] {
  const ordered = normalizeCueIndices(cues);

  return ordered.map((cue, idx) => {
    const text = (cue.translatedText || cue.sourceText).trim();
    const lines = text ? text.split('\n') : [''];
    const maxLineLength = Math.max(0, ...lines.map((l) => l.length));
    const lineCount = lines.length;
    const durationMs = Math.max(1, cue.endMs - cue.startMs);
    const charCount = text.replace(/\s+/g, ' ').length;
    const charsPerSecond = Number(((charCount / durationMs) * 1000).toFixed(1));
    const nextCue = ordered[idx + 1];
    const overlapNext = nextCue ? cue.endMs > nextCue.startMs : false;

    const warnings: SubtitleLineDiagnostic['warnings'] = [];
    if (charsPerSecond > rules.maxCharsPerSecond) warnings.push('TOO_FAST_CPS');
    if (maxLineLength > rules.maxCharsPerLine) warnings.push('LINE_TOO_LONG');
    if (lineCount > rules.maxLinesPerCue) warnings.push('TOO_MANY_LINES');
    if (durationMs < rules.minCueDurationMs) warnings.push('TOO_SHORT_DURATION');
    if (overlapNext) warnings.push('OVERLAPS_NEXT');

    return {
      cueId: cue.id,
      index: cue.index,
      charsPerSecond,
      maxLineLength,
      lineCount,
      durationMs,
      overlapNext,
      warnings,
    };
  });
}

export function findActiveCuesAtTime(
  cues: readonly SubtitleCue[],
  playbackMs: number,
  subtitleOffsetMs = 0,
): SubtitleCue[] {
  const effectiveMs = playbackMs - subtitleOffsetMs;
  if (cues.length === 0) return [];

  // Binary search first cue that might still be active
  let lo = 0;
  let hi = cues.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((cues[mid]?.endMs ?? 0) < effectiveMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const active: SubtitleCue[] = [];
  for (let i = Math.max(0, lo - 1); i < cues.length; i++) {
    const cue = cues[i]!;
    if (cue.startMs > effectiveMs) break;
    if (effectiveMs >= cue.startMs && effectiveMs <= cue.endMs) {
      active.push(cue);
    }
  }
  return active;
}

/**
 * Splits long ASR output into subtitle-friendly clauses/sentences while preserving
 * proportional start/end timestamps and avoiding short orphan cues.
 */
export function segmentTranscriptToTimedSubtitles(
  text: string,
  startMs: number,
  endMs: number,
  maxCharsPerSegment = 84,
): Array<{ text: string; startMs: number; endMs: number }> {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const duration = Math.max(400, endMs - startMs);

  // Split on sentence punctuation first (Latin, Devanagari danda, CJK period, Arabic question mark)
  const rawSentences = cleaned
    .split(/(?<=[.!?।。！？؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= maxCharsPerSegment) {
      chunks.push(sentence);
      continue;
    }
    // Split oversized sentences into balanced word chunks
    const words = sentence.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxCharsPerSegment && current) {
        chunks.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) chunks.push(current);
  }

  const totalChars = chunks.reduce((sum, c) => sum + Math.max(1, c.length), 0);
  const results: Array<{ text: string; startMs: number; endMs: number }> = [];
  let cursor = startMs;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const share = Math.max(1, chunk.length) / totalChars;
    const isLast = i === chunks.length - 1;
    const segEnd = isLast ? endMs : Math.min(endMs, Math.round(cursor + duration * share));
    results.push({
      text: wrapSubtitleLines(chunk, 42),
      startMs: Math.round(cursor),
      endMs: Math.max(Math.round(cursor) + 250, segEnd),
    });
    cursor = segEnd;
  }

  return results;
}

export function wrapSubtitleLines(text: string, maxCharsPerLine = 42): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxCharsPerLine) return clean;
  const words = clean.split(' ');
  if (words.length < 2) return clean;

  const targetMid = clean.length / 2;
  let bestSplit = -1;
  let bestDiff = Infinity;
  let running = 0;

  for (let i = 0; i < words.length - 1; i++) {
    running += (words[i]?.length ?? 0) + (i > 0 ? 1 : 0);
    const diff = Math.abs(running - targetMid);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i + 1;
    }
  }

  if (bestSplit <= 0) return clean;
  return `${words.slice(0, bestSplit).join(' ')}\n${words.slice(bestSplit).join(' ')}`;
}
