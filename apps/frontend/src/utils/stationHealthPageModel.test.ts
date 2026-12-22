/**
 * Station health page model: views, filters, status, sort, selection.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import { describe, expect, it } from 'vitest';

import { station, STATIONS } from '@/test/stationHealthFixtures';
import {
  ariaSort,
  colKind,
  colLabel,
  colNumeric,
  colTip,
  columnOrder,
  EMPTY_FILTERS,
  filterCount,
  HEALTH_VIEWS,
  inScope,
  isMetric,
  matchesStatus,
  nextSort,
  rankOrder,
  shownStations,
  sortArrow,
  sortValue,
  toggleSelection,
  viewSelection,
} from './stationHealthPageModel';

const [TTPP, TAPA, TBPB] = STATIONS as [
  (typeof STATIONS)[0],
  (typeof STATIONS)[0],
  (typeof STATIONS)[0],
];

describe('columns', () => {
  it('names kinds, labels, tips and alignment', () => {
    expect(isMetric('taf_timeliness')).toBe(true);
    expect(isMetric('errors')).toBe(false);
    expect(colKind('taf_timeliness')).toBe('pct');
    expect(colKind('wmo')).toBe('std');
    expect(colLabel('taf_timeliness')).toBe('TAF timeliness (%)');
    expect(colLabel('errors')).toBe('Converter errors');
    expect(colTip('iwxxm_xsd_pass')).toContain('IWXXM schema');
    expect(colTip('lowest')).toContain('weakest');
    expect(colNumeric('received')).toBe(true);
    expect(colNumeric('top_issue')).toBe(false);
    expect(HEALTH_VIEWS.all.cols).toHaveLength(9);
  });
});

describe('filters and status', () => {
  it('counts set filters and tests scope', () => {
    expect(filterCount(EMPTY_FILTERS)).toBe(0);
    expect(filterCount({ ...EMPTY_FILTERS, icao: 'CAR', group: 'cmo', q: 'x' })).toBe(
      2,
    );
    expect(inScope(TTPP, EMPTY_FILTERS)).toBe(true);
    expect(inScope(TTPP, { ...EMPTY_FILTERS, icao: 'NAM' })).toBe(false);
    expect(inScope(TTPP, { ...EMPTY_FILTERS, wmo: 'VI' })).toBe(false);
    expect(inScope(TTPP, { ...EMPTY_FILTERS, country: 'Barbados' })).toBe(false);
    expect(
      inScope(station('KJFK', { cmo_member: false }), {
        ...EMPTY_FILTERS,
        group: 'cmo',
      }),
    ).toBe(false);
    expect(inScope(TTPP, { ...EMPTY_FILTERS, q: ' piarco ' })).toBe(true);
    expect(inScope(TTPP, { ...EMPTY_FILTERS, q: 'zzz' })).toBe(false);
  });

  it('matches every status', () => {
    expect(matchesStatus(TTPP, 'all')).toBe(true);
    expect(matchesStatus(TBPB, 'ok')).toBe(true);
    expect(matchesStatus(TTPP, 'bad')).toBe(true);
    expect(matchesStatus(TTPP, 'rep')).toBe(true);
    expect(matchesStatus(TAPA, 'qual')).toBe(true);
    expect(matchesStatus(TAPA, 'conv')).toBe(true);
    expect(matchesStatus(TBPB, 'conv')).toBe(false);
  });
});

describe('sort', () => {
  it('reads sort values for every column', () => {
    expect(sortValue(TTPP, 'taf_timeliness')).toBe(0);
    expect(sortValue(TTPP, 'icao')).toBe('TTPP');
    expect(sortValue(TTPP, 'wmo')).toBe(0);
    expect(sortValue(TBPB, 'wmo')).toBe(1);
    expect(sortValue(station('X', { lowest: null }), 'lowest')).toBeNull();
    expect(sortValue(TTPP, 'lowest')).toBe(0);
    expect(sortValue(TTPP, 'top_issue')).toBe('');
    expect(sortValue(TAPA, 'top_issue')).toBe('Visibility group format');
    expect(sortValue(TAPA, 'converted')).toBe(92.5);
    expect(sortValue(TAPA, 'errors')).toBe(4);
    expect(sortValue(TAPA, 'received')).toBe(1488);
    expect(sortValue(TAPA, 'warnings')).toBe(12);
  });

  it('ranks not met first, then lowest, then id; no lowest goes last', () => {
    const none = station('AAAA', { wmo_met: false, lowest: null });
    const rows = shownStations([TBPB, TAPA, TTPP, none], 'all', 'rank', 1);
    expect(rows.map((s) => s.icao)).toEqual(['TTPP', 'TAPA', 'AAAA', 'TBPB']);
    const twin = station('TTPA', { ...TTPP, icao: 'TTPA' });
    expect(rankOrder(TTPP, twin)).toBe(1);
    expect(rankOrder(twin, TTPP)).toBe(-1);
    expect(rankOrder(TBPB, TTPP)).toBe(1);
    expect(rankOrder(TTPP, TBPB)).toBe(-1);
    expect(rankOrder(TTPP, none)).toBeLessThan(0);
    expect(columnOrder(TTPP, TAPA, 'top_issue', -1)).toBe(1);
    expect(columnOrder(TAPA, TBPB, 'taf_availability', 1)).toBe(1);
    expect(columnOrder(TBPB, TAPA, 'taf_availability', 1)).toBe(-1);
    expect(columnOrder(TBPB, TTPP, 'received', 1)).toBe(1);
    expect(columnOrder(TBPB, TTPP, 'received', -1)).toBe(-1);
  });

  it('sorts a column both ways with blanks last', () => {
    const asc = shownStations(STATIONS, 'all', 'taf_availability', 1).map(
      (s) => s.icao,
    );
    const desc = shownStations(STATIONS, 'all', 'taf_availability', -1).map(
      (s) => s.icao,
    );
    expect(asc).toEqual(['TBPB', 'TTPP', 'TAPA']);
    expect(desc).toEqual(['TBPB', 'TTPP', 'TAPA']);
    expect(columnOrder(TTPP, TAPA, 'top_issue', 1)).toBe(1);
    expect(columnOrder(TAPA, TTPP, 'top_issue', 1)).toBe(-1);
    expect(columnOrder(TAPA, TTPP, 'icao', -1)).toBe(1);
    expect(shownStations(STATIONS, 'conv', 'icao', 1).map((s) => s.icao)).toEqual([
      'TAPA',
    ]);
  });

  it('flips direction, gives aria-sort and arrows', () => {
    const rank = { sort: 'rank' as const, dir: 1 as const };
    expect(nextSort(rank, 'icao')).toEqual({ sort: 'icao', dir: 1 });
    expect(nextSort({ sort: 'icao', dir: 1 }, 'icao')).toEqual({
      sort: 'icao',
      dir: -1,
    });
    expect(nextSort({ sort: 'icao', dir: -1 }, 'icao')).toEqual({
      sort: 'icao',
      dir: 1,
    });
    expect(ariaSort(rank, 'icao')).toBe('none');
    expect(ariaSort({ sort: 'icao', dir: 1 }, 'icao')).toBe('ascending');
    expect(ariaSort({ sort: 'icao', dir: -1 }, 'icao')).toBe('descending');
    expect(sortArrow(rank, 'icao')).toBe('');
    expect(sortArrow({ sort: 'icao', dir: 1 }, 'icao')).toBe(' ▲');
    expect(sortArrow({ sort: 'icao', dir: -1 }, 'icao')).toBe(' ▼');
  });
});

describe('selection', () => {
  it('ticks up to four and ignores a fifth', () => {
    expect(toggleSelection([], 'A')).toEqual(['A']);
    expect(toggleSelection(['A'], 'A')).toEqual([]);
    expect(toggleSelection(['A', 'B', 'C', 'D'], 'E')).toEqual(['A', 'B', 'C', 'D']);
  });

  it('adds the viewed station, or starts again at four', () => {
    expect(viewSelection(['A'], 'A')).toEqual(['A']);
    expect(viewSelection(['A'], 'B')).toEqual(['A', 'B']);
    expect(viewSelection(['A', 'B', 'C', 'D'], 'E')).toEqual(['E']);
  });
});
