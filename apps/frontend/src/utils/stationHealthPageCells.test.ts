/**
 * Station health page text: cells, verdict, tiles, selection, foot.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import { describe, expect, it } from 'vitest';

import { overview, station, STATIONS } from '@/test/stationHealthFixtures';
import {
  compareLabel,
  compareTitle,
  footText,
  formatCount,
  formatPct,
  healthCell,
  healthTiles,
  healthVerdict,
  lowestText,
  MAX_LISTED_IDS,
  needsActionCount,
  needsActionLine,
  pageValues,
  selectionText,
} from './stationHealthPageCells';

const [TTPP, TAPA, TBPB] = STATIONS as [
  (typeof STATIONS)[0],
  (typeof STATIONS)[0],
  (typeof STATIONS)[0],
];

describe('cells', () => {
  it('formats numbers', () => {
    expect(formatPct(95)).toBe('95');
    expect(formatPct(93.25)).toBe('93.3');
    expect(formatCount(1488)).toBe('1,488');
    expect(lowestText(TTPP)).toBe('TAF timeliness 0%');
    expect(lowestText(station('X', { lowest: null }))).toBe('');
  });

  it('draws every column kind', () => {
    expect(healthCell(TTPP, 'taf_timeliness', 95)).toEqual({
      text: '0',
      mark: '▼',
      tone: 'bad',
    });
    expect(healthCell(TTPP, 'metar_timeliness', 95)).toEqual({
      text: '98',
      mark: '',
      tone: 'ink',
    });
    expect(healthCell(TAPA, 'taf_availability', 95)).toEqual({
      text: '',
      mark: '',
      tone: 'ink',
    });
    expect(healthCell(TBPB, 'wmo', 95)).toEqual({ text: 'Met', mark: '✓', tone: 'ok' });
    expect(healthCell(TTPP, 'wmo', 95)).toEqual({
      text: 'Not met',
      mark: '✕',
      tone: 'bad',
    });
    expect(healthCell(TTPP, 'lowest', 95).mark).toBe('▼');
    expect(healthCell(TBPB, 'lowest', 95)).toEqual({
      text: 'TAF timeliness 96%',
      mark: '',
      tone: 'ink',
    });
    expect(healthCell(station('X', { lowest: null }), 'lowest', 95).text).toBe('');
    expect(healthCell(TAPA, 'converted', 95)).toEqual({
      text: '92.5',
      mark: '▼',
      tone: 'bad',
    });
    expect(
      healthCell(station('X', { converted_pct: null }), 'converted', 95).text,
    ).toBe('');
    expect(healthCell(TAPA, 'top_issue', 95).text).toBe('Visibility group format');
    expect(healthCell(TTPP, 'top_issue', 95).text).toBe('');
    expect(healthCell(TAPA, 'errors', 95)).toEqual({
      text: '4',
      mark: '✕',
      tone: 'bad',
    });
    expect(healthCell(TTPP, 'errors', 95)).toEqual({
      text: '0',
      mark: '',
      tone: 'ink',
    });
    expect(healthCell(TTPP, 'received', 95).text).toBe('1,488');
    expect(healthCell(TTPP, 'warnings', 95).text).toBe('12');
  });
});

describe('verdict and tiles', () => {
  it('says no stations, all met, or some not met', () => {
    expect(healthVerdict([], 'Last 30 days')).toMatchObject({
      tone: 'neutral',
      action: null,
    });
    expect(healthVerdict([TBPB], 'Last 30 days')).toEqual({
      tone: 'ok',
      head: 'All 1 stations met WMO standards',
      sub: 'Last 30 days.',
      action: null,
    });
    expect(healthVerdict(STATIONS, 'Last 30 days')).toEqual({
      tone: 'bad',
      head: '1 of 3 stations met WMO standards',
      sub: 'Last 30 days. Not met: TTPP, TAPA.',
      action: 'Show the 2',
    });
  });

  it('builds the three tiles', () => {
    const [rep, qual, conv] = healthTiles(STATIONS);
    expect(rep).toMatchObject({
      big: '2 of 3 met',
      sub: 'Not met: TTPP',
      mark: '✕',
      tone: 'bad',
    });
    expect(qual).toMatchObject({ sub: 'Not met: TAPA' });
    expect(conv).toMatchObject({
      big: '4 errors at 1 stations',
      sub: 'Most: TAPA (4)',
      tone: 'bad',
    });
    const good = healthTiles([TBPB]);
    expect(good[0]).toMatchObject({ sub: 'All met', mark: '✓', tone: 'ok' });
    expect(good[2]).toMatchObject({ sub: 'No errors', mark: '✓', tone: 'ok' });
    const two = healthTiles([TAPA, station('ZZZZ', { errors: 9 })]);
    expect(two[2]?.sub).toBe('Most: ZZZZ (9)');
  });
});

describe('selection, compare and foot', () => {
  it('writes the selection line and button', () => {
    expect(selectionText(0)).toBe('Pick a station, or tick up to 4 to compare');
    expect(selectionText(2)).toBe('2 selected');
    expect(selectionText(4)).toBe('4 selected (most allowed)');
    expect(compareLabel([])).toBe('Compare');
    expect(compareLabel(['TTPP'])).toBe('View TTPP');
    expect(compareLabel(['TTPP', 'TAPA'])).toBe('Compare 2');
    expect(compareTitle([TTPP])).toBe('TTPP · Piarco: all metrics');
    expect(compareTitle([TTPP, TAPA])).toBe('Comparing 2 stations');
  });

  it('writes the foot and the needs action line', () => {
    expect(footText(2, 3, true, 95, 'Confirm CAR / CMO target')).toBe(
      'Showing 2 of 3 stations, not met first · Target 95% [confirm CAR / CMO target] · a blank cell means the metric does not apply',
    );
    expect(footText(2, 3, false, 90, '')).toBe(
      'Showing 2 of 3 stations · Target 90% · a blank cell means the metric does not apply',
    );
    expect(needsActionLine(1, 2)).toBe('1 open incident. 2 setup tasks.');
    expect(needsActionLine(0, 1)).toBe('0 open incidents. 1 setup task.');
  });

  it('L3: the badge counts open incidents and setup tasks, not below-target rows', () => {
    const needs = overview().needs_action;
    expect(needsActionCount(needs)).toEqual({ count: 3, setup: 2, line: true });
    expect(
      needsActionCount({
        ...needs,
        open_incidents: 0,
        stations_without_schedule: 0,
        schematron_not_run: false,
      }),
    ).toEqual({ count: 0, setup: 0, line: true });
    expect(
      needsActionCount({
        below_target: [],
        open_incidents: 0,
        stations_without_schedule: 0,
        schematron_not_run: false,
      }),
    ).toEqual({ count: 0, setup: 0, line: false });
  });

  it('L11: the verdict lists at most 12 ids, then "and N more"', () => {
    const bad = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        station(`TB${String(i).padStart(2, '0')}`, { wmo_met: false }),
      );
    expect(MAX_LISTED_IDS).toBe(12);
    expect(healthVerdict(bad(12), 'Last 30 days').sub).toBe(
      `Last 30 days. Not met: ${bad(12)
        .map((s) => s.icao)
        .join(', ')}.`,
    );
    expect(healthVerdict(bad(14), 'Last 30 days').sub).toMatch(/TB11 and 2 more\.$/);
  });

  it('gives page values with and without data', () => {
    const empty = pageValues(null);
    expect(empty).toMatchObject({
      target: 95,
      stations: [],
      countries: [],
      cmoConfigured: false,
    });
    expect(empty.notYet[2]).toBe('95% target [confirm CAR / CMO target]');
    const loaded = pageValues(overview({ target_pct: 90, target_note: '' }));
    expect(loaded.notYet[2]).toBe('90% target');
    expect(loaded.cmoConfigured).toBe(true);
    expect(loaded.cmo.label).toBe('CMO criteria');
  });
});
