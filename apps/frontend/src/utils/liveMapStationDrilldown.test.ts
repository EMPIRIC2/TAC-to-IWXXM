/**
 * Station drill-down helpers — evolve-auto matrix. [Corpus: product §F37/F9]
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import {
  compareMetarTrendToTafOutlook,
  extractMetarTrendFragment,
  extractTafOutlookSnippet,
  latestReportForProduct,
  selectedLayerQueryStationsMode,
  speciIntroducedSinceMetar,
  stationHealthFlagVisible,
} from './liveMapStationDrilldown';
import type { StationCluster } from './liveMapStationCluster';

function place(product: string, tac: string, observed: string): LivePlace {
  return {
    place_key: 'KJFK',
    product,
    latitude: 40.6,
    longitude: -73.7,
    reports: [{ tac, observed_at: observed }],
  };
}

function cluster(members: LivePlace[]): StationCluster {
  return {
    stationKey: 'KJFK',
    latitude: 40.6,
    longitude: -73.7,
    members,
  };
}

describe('liveMapStationDrilldown — success paths', () => {
  it('always includes METAR/SPECI/TAF in stations mode query', () => {
    const q = selectedLayerQueryStationsMode(new Set(['sigmet']), [
      'metar',
      'speci',
      'taf',
      'sigmet',
    ]);
    expect(q).toContain('metar');
    expect(q).toContain('speci');
    expect(q).toContain('taf');
    expect(q).not.toContain('sigmet');
  });

  it('picks newest report per product', () => {
    const c = cluster([
      place('metar', 'A', '2026-01-01T10:00:00Z'),
      place('metar', 'B', '2026-01-01T12:00:00Z'),
    ]);
    expect(latestReportForProduct(c, 'metar')?.report.tac).toBe('B');
  });

  it('lists SPECI newer than routine METAR', () => {
    const c = cluster([
      place('metar', 'M', '2026-01-01T10:00:00Z'),
      place('speci', 'S1', '2026-01-01T11:00:00Z'),
    ]);
    expect(speciIntroducedSinceMetar(c).map((r) => r.tac)).toEqual(['S1']);
  });

  it('compares METAR TREND and TAF outlook', () => {
    const metar = 'METAR KJFK 121200Z 31015KT TREND NOSIG =';
    const taf = 'TAF KJFK 121100Z 1212/1312 FM1200 BECMG 1416 02010KT =';
    expect(extractMetarTrendFragment(metar)).toBe('NOSIG');
    expect(extractTafOutlookSnippet(taf)).toMatch(/BECMG/);
    const cmp = compareMetarTrendToTafOutlook(metar, taf);
    expect(cmp.differs).toBe(true);
  });
});

describe('liveMapStationDrilldown — failure / empty', () => {
  it('returns null when product missing', () => {
    const c = cluster([place('taf', 'T', '2026-01-01T10:00:00Z')]);
    expect(latestReportForProduct(c, 'metar')).toBeNull();
  });

  it('handles empty cluster SPECI list', () => {
    const c = cluster([place('metar', 'M', '2026-01-01T10:00:00Z')]);
    expect(speciIntroducedSinceMetar(c)).toEqual([]);
  });
});

describe('liveMapStationDrilldown — validation', () => {
  it('flags health when grade below B or tier1 concern', () => {
    expect(stationHealthFlagVisible('C', [])).toBe(true);
    expect(stationHealthFlagVisible('A', [{ band: 'concern' }])).toBe(true);
    expect(stationHealthFlagVisible('A', [{ band: 'ok' }])).toBe(false);
    expect(stationHealthFlagVisible('B', [])).toBe(false);
  });
});
