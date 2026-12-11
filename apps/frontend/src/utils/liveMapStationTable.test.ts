/**
 * Station table filters and sorts (F37).
 */

import { describe, expect, it } from 'vitest';
import { decodeMetarFields } from './liveMapMetarDecode';
import { tafInForce } from './liveMapForecastDecode';
import type { StationRow } from './liveMapStationRows';
import {
  LIVE_MAP_TABLE_DEFAULT_FILTERS,
  LIVE_MAP_TABLE_SORTS,
  availableSorts,
  filterStationRows,
  rowMatchesAge,
  rowMatchesFind,
  rowMatchesProduct,
  rowMatchesWeather,
  sortStationRows,
  stationCountText,
  stationRowSortKey,
  drawnTableRows,
} from './liveMapStationTable';

const NOW = Date.parse('2026-12-08T13:00:00Z');

function row(overrides: Partial<StationRow> & { icao: string }): StationRow {
  return {
    name: '',
    observation: null,
    observationProduct: 'metar',
    observedMs: NOW - 600_000,
    decoded: decodeMetarFields('09012KT 9999 FEW018'),
    age: { text: '10 min', stale: false, minutes: 10 },
    flags: [],
    trend: '',
    taf: tafInForce(undefined, undefined, NOW),
    tafReport: null,
    agree: '',
    nextTaf: '',
    grade: null,
    speciInLastHour: false,
    ...overrides,
  };
}

const PIARCO = row({ icao: 'TTPP', name: 'Piarco Intl', grade: 'A' });
const BELIZE = row({
  icao: 'MZBZ',
  name: 'Philip Goldson',
  grade: 'F',
  observedMs: NOW - 7_200_000,
  age: { text: '2 h', stale: true, minutes: 120 },
  decoded: decodeMetarFields('27025G35KT 3000 TSRA BKN010'),
  speciInLastHour: true,
  flags: ['SPECI', 'TAF AMD'],
  tafReport: { observed_at: 'x', tac: 'TAF AMD' },
});
const EMPTY = row({
  icao: 'MKJP',
  decoded: null,
  observedMs: null,
  age: { text: '—', stale: false, minutes: null },
});

describe('row filters', () => {
  it('matches find on ICAO prefix or name fragment', () => {
    expect(rowMatchesFind(PIARCO, '')).toBe(true);
    expect(rowMatchesFind(PIARCO, 'tt')).toBe(true);
    expect(rowMatchesFind(PIARCO, 'piar')).toBe(true);
    expect(rowMatchesFind(PIARCO, 'MZ')).toBe(false);
  });

  it('matches product filters', () => {
    expect(rowMatchesProduct(PIARCO, 'any')).toBe(true);
    expect(rowMatchesProduct(BELIZE, 'speci-1h')).toBe(true);
    expect(rowMatchesProduct(PIARCO, 'speci-1h')).toBe(false);
    expect(rowMatchesProduct(BELIZE, 'has-taf')).toBe(true);
    expect(rowMatchesProduct(PIARCO, 'has-taf')).toBe(false);
    expect(rowMatchesProduct(BELIZE, 'taf-amd')).toBe(true);
    expect(rowMatchesProduct(PIARCO, 'taf-amd')).toBe(false);
  });

  it('matches weather filters', () => {
    expect(rowMatchesWeather(PIARCO, 'any')).toBe(true);
    expect(rowMatchesWeather(BELIZE, 'precip')).toBe(true);
    expect(rowMatchesWeather(EMPTY, 'precip')).toBe(false);
    expect(rowMatchesWeather(BELIZE, 'ts')).toBe(true);
    expect(rowMatchesWeather(PIARCO, 'ts')).toBe(false);
    expect(rowMatchesWeather(BELIZE, 'vis-5km')).toBe(true);
    expect(rowMatchesWeather(PIARCO, 'vis-5km')).toBe(false);
    expect(rowMatchesWeather(EMPTY, 'vis-5km')).toBe(false);
    expect(rowMatchesWeather(BELIZE, 'wind-20kt')).toBe(true);
    expect(rowMatchesWeather(PIARCO, 'wind-20kt')).toBe(false);
    expect(rowMatchesWeather(EMPTY, 'wind-20kt')).toBe(false);
  });

  it('matches age filters', () => {
    expect(rowMatchesAge(PIARCO, 'any')).toBe(true);
    expect(rowMatchesAge(PIARCO, 'under-30')).toBe(true);
    expect(rowMatchesAge(BELIZE, 'under-30')).toBe(false);
    expect(rowMatchesAge(EMPTY, 'under-30')).toBe(false);
    expect(rowMatchesAge(BELIZE, 'over-60')).toBe(true);
    expect(rowMatchesAge(PIARCO, 'over-60')).toBe(false);
    expect(rowMatchesAge(EMPTY, 'over-60')).toBe(false);
  });

  it('combines every filter', () => {
    expect(
      filterStationRows([PIARCO, BELIZE, EMPTY], LIVE_MAP_TABLE_DEFAULT_FILTERS),
    ).toHaveLength(3);
    expect(
      filterStationRows([PIARCO, BELIZE, EMPTY], {
        find: 'M',
        product: 'has-taf',
        weather: 'ts',
        age: 'over-60',
      }),
    ).toEqual([BELIZE]);
  });
});

describe('sorts', () => {
  it('orders rows by each sort and keeps nulls last', () => {
    const rows = [PIARCO, BELIZE, EMPTY];
    expect(sortStationRows(rows, 'newest').map((item) => item.icao)).toEqual([
      'TTPP',
      'MZBZ',
      'MKJP',
    ]);
    expect(sortStationRows(rows, 'oldest').map((item) => item.icao)).toEqual([
      'MZBZ',
      'TTPP',
      'MKJP',
    ]);
    expect(sortStationRows(rows, 'icao').map((item) => item.icao)).toEqual([
      'MKJP',
      'MZBZ',
      'TTPP',
    ]);
    expect(sortStationRows(rows, 'health').map((item) => item.icao)).toEqual([
      'MZBZ',
      'TTPP',
      'MKJP',
    ]);
    expect(sortStationRows(rows, 'visibility').map((item) => item.icao)).toEqual([
      'MZBZ',
      'TTPP',
      'MKJP',
    ]);
    expect(sortStationRows(rows, 'wind').map((item) => item.icao)).toEqual([
      'MZBZ',
      'TTPP',
      'MKJP',
    ]);
    expect(sortStationRows([EMPTY, PIARCO], 'newest').map((item) => item.icao)).toEqual(
      ['TTPP', 'MKJP'],
    );
    expect(
      sortStationRows([EMPTY, row({ icao: 'AAAA', observedMs: null })], 'newest').map(
        (item) => item.icao,
      ),
    ).toEqual(['AAAA', 'MKJP']);
    expect(stationRowSortKey(EMPTY, 'wind')).toBe(Number.POSITIVE_INFINITY);
    expect(
      stationRowSortKey(row({ icao: 'X', decoded: decodeMetarFields('9999') }), 'wind'),
    ).toBe(-0);
    expect(
      stationRowSortKey(
        row({ icao: 'X', decoded: decodeMetarFields('09012KT') }),
        'wind',
      ),
    ).toBe(-12);
  });

  it('offers the health sort only with the overlay on', () => {
    expect(availableSorts(false).map((sort) => sort.id)).not.toContain('health');
    expect(availableSorts(true)).toHaveLength(LIVE_MAP_TABLE_SORTS.length);
    expect(stationCountText(2, 5)).toBe('2 of 5');
  });
});

describe('drawnTableRows', () => {
  it('hides rows while clustered without a Find term and caps otherwise', () => {
    const rows = Array.from({ length: 3 }, (_, i) => ({ icao: `S${i}` })) as never[];
    expect(drawnTableRows(rows, true, ' ')).toEqual({
      shown: [],
      capNote: '',
      needsZoom: true,
    });
    expect(drawnTableRows(rows, true, 'S1').shown).toHaveLength(3);
    expect(drawnTableRows(rows, false, '').capNote).toBe('');
  });
});
