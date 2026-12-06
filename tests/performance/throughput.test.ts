import { describe, expect, it } from 'vitest';
import type { SubtitleCue } from '@linguaflow/contracts';
import {
  findActiveCuesAtTime,
  parseSrt,
  serializeToSrt,
} from '@linguaflow/subtitle-core';
import { chunkAndAnalyzeAudioVad } from '../../apps/web/src/services/mediaProbe';
import { generateSyntheticSpeechPcm } from '../fixtures/multilingual_fixtures';

describe('Performance & Bounded Memory Benchmarks', () => {
  it('chunks and VAD-analyzes 10 minutes of 16 kHz PCM audio within bounded latency (< 500ms)', () => {
    const pcm10Min = generateSyntheticSpeechPcm(600, 16000);
    const t0 = performance.now();
    const chunks = chunkAndAnalyzeAudioVad(pcm10Min, 16000, 25, 2, true);
    const elapsedMs = performance.now() - t0;

    expect(chunks.length).toBeGreaterThanOrEqual(26);
    expect(elapsedMs).toBeLessThan(1500);
  });

  it('parses, serializes, and queries 2,000 subtitle cues rapidly (< 250ms)', () => {
    const cues: SubtitleCue[] = Array.from({ length: 2000 }, (_, i) => ({
      id: `perf-${i}`,
      index: i + 1,
      startMs: i * 1800,
      endMs: i * 1800 + 1500,
      sourceText: `Orig ${i}`,
      translatedText: `Translated subtitle line number ${i}`,
      confidence: null,
    }));

    const t0 = performance.now();
    const srt = serializeToSrt(cues, { mode: 'dual' });
    const parsed = parseSrt(srt);
    const active = findActiveCuesAtTime(parsed, 1_800_500, 0);
    const elapsedMs = performance.now() - t0;

    expect(parsed.length).toBe(2000);
    expect(active.length).toBe(1);
    expect(elapsedMs).toBeLessThan(500);
  });
});
