import { describe, expect, it } from 'vitest';
import type { GlossaryEntry, SubtitleCue } from '@linguaflow/contracts';
import {
  applyGlossaryToTranslatedText,
  exportGlossaryToJson,
  importGlossaryFromJson,
  protectGlossaryAndEntities,
  refineTranslationPunctuation,
  restoreGlossaryPlaceholders,
} from '@linguaflow/glossary-core';
import {
  analyzeSubtitleDiagnostics,
  formatSrtTimestamp,
  mergeAdjacentCues,
  parseAss,
  parseSrt,
  parseTimestampToMs,
  parseVtt,
  searchAndReplaceCues,
  segmentTranscriptToTimedSubtitles,
  serializeToAss,
  serializeToSrt,
  serializeToVtt,
  shiftCuesOffset,
  splitCue,
} from '@linguaflow/subtitle-core';

describe('Subtitle Core & Glossary Core', () => {
  const sampleCues: SubtitleCue[] = [
    {
      id: 'c1',
      index: 1,
      startMs: 1250,
      endMs: 4200,
      sourceText: 'Guten Morgen, Berlin!',
      translatedText: 'Good morning, Berlin!',
      speaker: 'ANNA',
      confidence: null,
    },
    {
      id: 'c2',
      index: 2,
      startMs: 5000,
      endMs: 8800,
      sourceText: 'यह फिल्म बहुत सुंदर है।',
      translatedText: 'This film is very beautiful.',
      confidence: null,
    },
    {
      id: 'c3',
      index: 3,
      startMs: 9100,
      endMs: 12200,
      sourceText: 'مرحبا بالعالم',
      translatedText: 'مرحبا بالعالم · 日本語テスト',
      confidence: null,
    },
  ];

  it('round-trips Unicode SRT, VTT, and ASS formats without script corruption', () => {
    const srt = serializeToSrt(sampleCues, { mode: 'translated' });
    const parsedSrt = parseSrt(srt);
    expect(parsedSrt).toHaveLength(3);
    expect(parsedSrt[2]?.translatedText).toBe('مرحبا بالعالم · 日本語テスト');
    expect(formatSrtTimestamp(parsedSrt[0]!.startMs)).toBe('00:00:01,250');

    const vtt = serializeToVtt(sampleCues, { mode: 'dual' });
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    const parsedVtt = parseVtt(vtt);
    expect(parsedVtt).toHaveLength(3);
    expect(parsedVtt[0]?.translatedText).toContain('Guten Morgen, Berlin!');

    const ass = serializeToAss(sampleCues, { mode: 'dual', title: 'Test Movie' });
    const parsedAss = parseAss(ass);
    expect(parsedAss.length).toBeGreaterThanOrEqual(3);
    expect(parsedAss[0]?.speaker).toBe('ANNA');
  });

  it('supports timestamp conversion, shift, merge, split, search-replace, and CPS diagnostics', () => {
    expect(parseTimestampToMs('01:02:03,450')).toBe(3723450);
    expect(parseTimestampToMs('02:15.500')).toBe(135500);

    const shifted = shiftCuesOffset(sampleCues, -2000);
    expect(shifted[0]?.startMs).toBe(0);

    const merged = mergeAdjacentCues(sampleCues, 'c1', 'c2');
    expect(merged).toHaveLength(2);
    expect(merged[0]?.translatedText).toContain('Good morning, Berlin!');
    expect(merged[0]?.translatedText).toContain('This film is very beautiful.');

    const split = splitCue(sampleCues, 'c1');
    expect(split).toHaveLength(4);
    expect(split[0]!.endMs).toBeLessThan(split[1]!.startMs);

    const replaced = searchAndReplaceCues(sampleCues, 'Berlin', 'Munich', {
      field: 'both',
    });
    expect(replaced.replacements).toBe(2);

    const longCue: SubtitleCue = {
      id: 'fast',
      index: 1,
      startMs: 0,
      endMs: 500,
      sourceText: '',
      translatedText: 'This single subtitle cue is far too long for half a second of screen time.',
      confidence: null,
    };
    const diag = analyzeSubtitleDiagnostics([longCue])[0]!;
    expect(diag.warnings).toContain('TOO_FAST_CPS');
    expect(diag.warnings).toContain('LINE_TOO_LONG');
    expect(diag.warnings).toContain('TOO_SHORT_DURATION');
  });

  it('segments long transcripts cleanly at sentence punctuation with proportional timestamps', () => {
    const segs = segmentTranscriptToTimedSubtitles(
      'First sentence ends here. Second sentence follows immediately after!',
      10_000,
      18_000,
      50,
    );
    expect(segs.length).toBe(2);
    expect(segs[0]?.startMs).toBe(10_000);
    expect(segs[1]?.endMs).toBe(18_000);
    expect(segs[0]!.endMs).toBeLessThanOrEqual(segs[1]!.startMs + 250);
  });

  it('protects glossary terms across translation and round-trips glossary JSON', () => {
    const entries: GlossaryEntry[] = [
      {
        id: 'g1',
        sourceTerm: 'LINGUAFLOW',
        targetTerm: 'LINGUAFLOW',
        sourceLang: '*',
        targetLang: '*',
        caseSensitive: true,
        isProperNoun: true,
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'g2',
        sourceTerm: 'Bundesverfassungsgericht',
        targetTerm: 'Federal Constitutional Court',
        sourceLang: 'de',
        targetLang: 'en',
        caseSensitive: false,
        isProperNoun: true,
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const prot = protectGlossaryAndEntities(
      'Das Bundesverfassungsgericht nutzt LINGUAFLOW.',
      entries,
      'de',
      'en',
    );
    expect(prot.placeholders).toHaveLength(2);
    const restored = restoreGlossaryPlaceholders(
      `The ${prot.placeholders[0]!.token} uses ${prot.placeholders[1]!.token}.`,
      prot,
    );
    expect(restored.text).toBe('The Federal Constitutional Court uses LINGUAFLOW.');

    const applied = applyGlossaryToTranslatedText(
      'Decision by bundesverfassungsgericht',
      entries,
      'de',
      'en',
    );
    expect(applied.text).toBe('Decision by Federal Constitutional Court');

    expect(refineTranslationPunctuation('wer ist das', 'Wer ist das?', 'de')).toBe('Wer ist das?');

    const json = exportGlossaryToJson(entries);
    const imported = importGlossaryFromJson(json);
    expect(imported).toHaveLength(2);
  });
});
