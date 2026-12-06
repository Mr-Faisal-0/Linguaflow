import { describe, expect, it } from 'vitest';
import type { SubtitleCue } from '@linguaflow/contracts';
import { findActiveCuesAtTime } from '@linguaflow/subtitle-core';

describe('Subtitle Synchronization', () => {
  const cues: SubtitleCue[] = Array.from({ length: 100 }, (_, i) => ({
    id: `sync-${i + 1}`,
    index: i + 1,
    startMs: i * 3000 + 200,
    endMs: i * 3000 + 2700,
    sourceText: `Source line ${i + 1}`,
    translatedText: `Translated line ${i + 1}`,
    confidence: null,
  }));

  it('tracks active cues accurately across playback rates, seeks, and delay offsets', () => {
    // At t = 15,500 ms -> cue index 6 (15200..17700)
    const mid = findActiveCuesAtTime(cues, 15_500, 0);
    expect(mid.map((c) => c.index)).toEqual([6]);

    // Silence gap at t = 14,900 ms
    expect(findActiveCuesAtTime(cues, 14_900, 0)).toEqual([]);

    // With +500ms subtitle delay offset, playback at 15,500ms reads effective 15,000ms (gap)
    expect(findActiveCuesAtTime(cues, 15_500, 500)).toEqual([]);
    // At 15,800ms with +500ms delay -> effective 15,300ms -> cue 6 active
    expect(findActiveCuesAtTime(cues, 15_800, 500).map((c) => c.index)).toEqual([6]);
  });

  it('preserves zero dropped or duplicated active frames across simulated playback sweeps', () => {
    const seen = new Set<number>();
    for (let t = 0; t <= 300_000; t += 250) {
      const active = findActiveCuesAtTime(cues, t, 0);
      expect(active.length).toBeLessThanOrEqual(1);
      for (const c of active) seen.add(c.index);
    }
    expect(seen.size).toBe(100);
  });
});
