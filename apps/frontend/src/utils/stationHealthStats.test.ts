/**
 * TC-SH-018 - stat tile values.
 */
import { describe, expect, it } from 'vitest';
import type { StationHealthListItem } from './stationHealthApi';
import {
  computeStationHealthStats,
  formatEvalOneLiner,
  formatSilentStations,
} from './stationHealthStats';

function station(
  icao: string,
  dim?: { score_pct: number | null; numerator: number; denominator: number },
): StationHealthListItem {
  return {
    icao,
    overall_grade: 'B',
    overall_score: 80,
    products: [],
    tier1_dimensions: dim
      ? [{ id: 'metar_availability', label: 'x', band: 'B', source: 's', ...dim }]
      : undefined,
  };
}

describe('computeStationHealthStats', () => {
  it('counts graded, grade mix, ICAO line and silent stations', () => {
    const stats = computeStationHealthStats(
      [
        station('TTPP', { score_pct: 99, numerator: 10, denominator: 10 }),
        station('MZBZ', { score_pct: 80, numerator: 8, denominator: 10 }),
        station('MKJP', { score_pct: 0, numerator: 0, denominator: 10 }),
        station('TNCM', { score_pct: null, numerator: 0, denominator: 0 }),
        station('NODIM'),
      ],
      { A: 1, B: 2, F: 1 },
      12,
    );
    expect(stats.graded).toBe(5);
    expect(stats.total).toBe(12);
    expect(stats.gradeMix.map((row) => row.count)).toEqual([1, 2, 0, 0, 1]);
    expect(stats.gradeMix[0]?.pct).toBe(25);
    expect(stats.belowIcaoLine).toBe(2);
    expect(stats.silent).toEqual(['MKJP']);
  });

  it('handles an empty list with no grade counts and no total', () => {
    const stats = computeStationHealthStats([], {}, undefined);
    expect(stats.total).toBe(0);
    expect(stats.gradeMix.every((row) => row.pct === 0)).toBe(true);
    expect(stats.silent).toEqual([]);
  });
});

describe('formatSilentStations', () => {
  it('shows None, a short list, or a +n tail', () => {
    expect(formatSilentStations([])).toBe('None');
    expect(formatSilentStations(['A', 'B'])).toBe('A, B');
    expect(formatSilentStations(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C +2');
  });
});

describe('formatEvalOneLiner', () => {
  it('shows the loading copy before the snapshot arrives', () => {
    expect(formatEvalOneLiner(null)).toMatch(/Loading/);
  });

  it('joins the counts and tolerates a missing iwxxm block', () => {
    const base = {
      computed_at: 'now',
      window_hours: 24,
      products: [],
      partial_decode_count: 1,
      lint_count: 2,
      top_lint_codes: [],
      convert_failure_count: 3,
      failure_locations: [],
      product_breakdown: [],
    };
    expect(
      formatEvalOneLiner({ ...base, iwxxm_validation: { pass: 4, fail: 5, skip: 0 } }),
    ).toBe('Partial decode 1 · Lint 2 · Convert fail 3 · IWXXM pass 4 / fail 5');
    expect(
      formatEvalOneLiner({
        ...base,
        iwxxm_validation: undefined as unknown as {
          pass: number;
          fail: number;
          skip: number;
        },
      }),
    ).toContain('IWXXM pass 0 / fail 0');
  });
});
