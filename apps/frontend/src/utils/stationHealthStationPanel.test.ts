/**
 * TC-SH-017 - station panel helpers.
 */
import { describe, expect, it } from 'vitest';
import type {
  StationHealthSeriesPoint,
  StationTier1Dimension,
} from './stationHealthApi';
import {
  bandFillClass,
  dimensionBarPct,
  dimensionScoreText,
  formatBucketDay,
  orderedTier1,
  panelWindowKey,
  sparklineAriaLabel,
  sparklineBars,
  sparklineCaption,
  tier2Flags,
  topIssueCodes,
} from './stationHealthStationPanel';

const point = (
  t: string,
  score_pct: number | null,
  band = 'A',
): StationHealthSeriesPoint => ({ t, score_pct, band, numerator: 1, denominator: 1 });

describe('stationHealthStationPanel helpers', () => {
  it('coerces window keys', () => {
    expect(panelWindowKey('30d')).toBe('30d');
    expect(panelWindowKey('bogus')).toBe('6h');
  });

  it('maps bands and grades to fill classes', () => {
    expect(bandFillClass('A')).toContain('emerald');
    expect(bandFillClass('b')).toContain('yellow');
    expect(bandFillClass('C')).toContain('orange');
    expect(bandFillClass('D')).toContain('orange');
    expect(bandFillClass('F')).toContain('red');
    expect(bandFillClass('black')).toContain('red');
    expect(bandFillClass('pink')).toContain('red');
    expect(bandFillClass('n/a')).toContain('gray');
    expect(bandFillClass(null)).toContain('gray');
  });

  it('formats bucket days and falls back for bad dates', () => {
    expect(formatBucketDay('2026-11-14T00:00:00Z')).toBe('14 Nov');
    expect(formatBucketDay('not-a-date')).toBe('not-a-date');
  });

  it('builds sparkline bars with clamped heights and no-data stubs', () => {
    const bars = sparklineBars([
      point('2026-11-01T00:00:00Z', 150),
      point('2026-11-02T00:00:00Z', -5, 'F'),
      point('2026-11-03T00:00:00Z', null, 'n/a'),
      point('2026-11-04T00:00:00Z', Number.NaN, 'n/a'),
      point('2026-11-05T00:00:00Z', 72, 'C'),
    ]);
    expect(bars[0]?.heightPct).toBe(100);
    expect(bars[1]?.heightPct).toBe(4);
    expect(bars[1]?.fillClass).toContain('red');
    expect(bars[2]?.title).toContain('no data');
    expect(bars[3]?.heightPct).toBe(4);
    expect(bars[4]?.title).toBe('05 Nov: 72 % (1/1)');
  });

  it('captions the lowest scored bucket or the absence of scores', () => {
    expect(sparklineCaption([point('2026-11-01T00:00:00Z', null)])).toBe(
      'No scored days in this window.',
    );
    const points = [
      point('2026-11-01T00:00:00Z', 90),
      point('2026-11-02T00:00:00Z', 72),
      point('2026-11-03T00:00:00Z', null),
      point('2026-11-04T00:00:00Z', 95),
    ];
    expect(sparklineCaption(points)).toBe(
      'Lowest 72 % on 02 Nov (3 of 4 days scored).',
    );
    expect(sparklineAriaLabel(points)).toBe(
      'METAR availability by day, 4 bars. Lowest 72 % on 02 Nov (3 of 4 days scored).',
    );
  });

  it('ranks top issue codes and drops zero counts', () => {
    expect(topIssueCodes(null)).toEqual([]);
    expect(topIssueCodes({ Z: 2, A: 2, B: 5, C: 0, D: 1 })).toEqual([
      { code: 'B', count: 5 },
      { code: 'A', count: 2 },
      { code: 'Z', count: 2 },
    ]);
  });

  it('keeps only set Tier 2 flags', () => {
    expect(tier2Flags(undefined)).toEqual([]);
    expect(tier2Flags({ a: 0, b: null, c: false, d: 3, e: 'x', f: true })).toEqual([
      { key: 'd', value: '3' },
      { key: 'e', value: 'x' },
      { key: 'f', value: 'true' },
    ]);
  });

  it('orders Tier 1 dimensions and formats scores and bars', () => {
    const dim = (id: string, score_pct: number | null): StationTier1Dimension => ({
      id,
      label: id,
      score_pct,
      band: 'A',
      numerator: 1,
      denominator: 1,
      source: 's',
    });
    expect(orderedTier1(undefined, ['a'])).toEqual([]);
    const ordered = orderedTier1(
      {
        overall_grade: 'A',
        overall_score: 1,
        tier1_dimensions: [dim('b', 50), dim('a', 10)],
      },
      ['a', 'b', 'c'],
    );
    expect(ordered.map((row) => row.id)).toEqual(['a', 'b']);
    expect(dimensionScoreText(dim('a', 95.4))).toBe('95 %');
    expect(dimensionScoreText(dim('a', null))).toBe('n/a');
    expect(dimensionBarPct(dim('a', null))).toBe(0);
    expect(dimensionBarPct(dim('a', 120))).toBe(100);
    expect(dimensionBarPct(dim('a', -3))).toBe(0);
    expect(dimensionBarPct(dim('a', 40))).toBe(40);
  });
});
