/**
 * Station health overview normaliser: safe defaults for missing fields and
 * percents kept from 0 to 100 (findings M10 and L6), isolated option text
 * (finding L13).
 * [Corpus: tests] [Corpus: api]
 */
import { describe, expect, it } from 'vitest';

import {
  clampPct,
  isolateText,
  normalizeOverview,
  normalizeStation,
  safeText,
} from './stationHealthPageNormalize';

const DEFAULTS = { targetNote: 'Note', cmoLabel: 'CMO', cmoNote: 'To confirm' };

describe('normalizeStation', () => {
  it('M10: a row with null and missing fields gets safe defaults', () => {
    const row = normalizeStation({
      icao: 'ttpp',
      name: null,
      country: null,
      icao_region: null,
      metrics: { taf_timeliness: null, metar_timeliness: 'x' },
      lowest: { metric_id: 'nope', pct: 4 },
      received: null,
      top_issue: { code: 'VIS', label: null, count: 2 },
    });
    expect(row).toMatchObject({
      icao: 'TTPP',
      name: '',
      country: '',
      icao_region: '',
      wmo_region: '',
      cmo_member: false,
      wmo_met: false,
      lowest: null,
      received: 0,
      errors: 0,
      converted_pct: null,
      top_issue: 'VIS',
      has_schedule: false,
    });
    expect(row.metrics.taf_timeliness).toBeNull();
    expect(row.metrics.metar_timeliness).toBeNull();
    expect(Object.keys(row.metrics)).toHaveLength(9);
  });

  it('M10: reads labels, text issues and true flags; a non-object is an empty row', () => {
    expect(
      normalizeStation({
        icao: 'TAPA',
        cmo_member: true,
        reporting_met: true,
        quality_met: true,
        wmo_met: true,
        has_schedule: true,
        lowest: { metric_id: 'taf_timeliness', pct: 120 },
        top_issue: { code: 'VIS', label: 'Visibility' },
      }),
    ).toMatchObject({
      cmo_member: true,
      wmo_met: true,
      has_schedule: true,
      lowest: { metric_id: 'taf_timeliness', pct: 100 },
      top_issue: 'Visibility',
    });
    expect(normalizeStation({ top_issue: 'Wind' }).top_issue).toBe('Wind');
    expect(normalizeStation({ top_issue: '' }).top_issue).toBeNull();
    expect(normalizeStation({ top_issue: {} }).top_issue).toBeNull();
    expect(normalizeStation(null).icao).toBe('');
    expect(normalizeStation([1]).name).toBe('');
  });
});

describe('L6 percents', () => {
  it('L6: clampPct keeps a percent from 0 to 100 and drops non-numbers', () => {
    expect(clampPct(-5)).toBe(0);
    expect(clampPct(150)).toBe(100);
    expect(clampPct(42.5)).toBe(42.5);
    expect(clampPct(Number.NaN)).toBeNull();
    expect(clampPct('50')).toBeNull();
    expect(clampPct(null)).toBeNull();
  });
});

describe('normalizeOverview', () => {
  it('M10: an empty answer gives a page-safe overview', () => {
    expect(normalizeOverview({}, DEFAULTS)).toEqual({
      window: '',
      range: { start: '', end: '' },
      computed_at: '',
      target_pct: 95,
      target_note: 'Note',
      cmo_criteria: { label: 'CMO', configured: false, note: 'To confirm' },
      schematron_in_monitoring: false,
      stations: [],
      summary: {
        station_count: 0,
        met_count: 0,
        reporting_met_count: 0,
        quality_met_count: 0,
        error_total: 0,
        error_station_count: 0,
        worst_error_station: null,
      },
      needs_action: {
        below_target: [],
        stations_without_schedule: 0,
        open_incidents: 0,
        schematron_not_run: false,
      },
      countries: [],
    });
  });

  it('M10/L6: keeps valid values, clamps percents and drops bad items', () => {
    const data = normalizeOverview(
      {
        window: '30d',
        range: { start: 'a', end: 'b' },
        target_pct: 140,
        target_note: '',
        cmo_criteria: { label: 'Rule', configured: true, note: '' },
        schematron_in_monitoring: true,
        stations: [{ icao: 'TTPP', name: 'Piarco' }, { name: 'no id' }],
        summary: { station_count: 1, worst_error_station: 'TTPP' },
        needs_action: {
          below_target: [
            { icao: 'ttpp', metric_id: 'taf_timeliness', pct: -3 },
            { icao: '', metric_id: 'taf_timeliness', pct: 1 },
            { icao: 'TAPA', metric_id: 'bad', pct: 1 },
            { icao: 'TAPA', metric_id: 'taf_timeliness', pct: null },
          ],
          stations_without_schedule: 2,
          open_incidents: 1,
          schematron_not_run: true,
        },
        countries: ['Barbados', null, ''],
      },
      DEFAULTS,
    );
    expect(data.target_pct).toBe(100);
    expect(data.target_note).toBe('');
    expect(data.cmo_criteria).toEqual({ label: 'Rule', configured: true, note: '' });
    expect(data.schematron_in_monitoring).toBe(true);
    expect(data.stations.map((s) => s.icao)).toEqual(['TTPP']);
    expect(data.summary.worst_error_station).toBe('TTPP');
    expect(data.needs_action).toEqual({
      below_target: [{ icao: 'TTPP', metric_id: 'taf_timeliness', pct: 0 }],
      stations_without_schedule: 2,
      open_incidents: 1,
      schematron_not_run: true,
    });
    expect(data.countries).toEqual(['Barbados']);
  });
});

describe('text helpers', () => {
  it('safeText falls back for non-text', () => {
    expect(safeText('a')).toBe('a');
    expect(safeText(3, 'x')).toBe('x');
    expect(safeText(null)).toBe('');
  });

  it('L13: isolateText wraps text in FSI and PDI marks', () => {
    expect(isolateText('Piarco')).toBe('\u2068Piarco\u2069');
    expect(isolateText('')).toBe('');
  });
});
