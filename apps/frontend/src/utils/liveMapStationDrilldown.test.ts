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
  stationClustersFromPlaces,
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
      {
        place_key: 'KJFK',
        product: 'speci',
        latitude: 40.6,
        longitude: -73.7,
        reports: [
          { tac: 'S2', observed_at: '2026-01-01T12:00:00Z' },
          { tac: 'S1', observed_at: '2026-01-01T11:00:00Z' },
          { tac: 'S0', observed_at: '2026-01-01T09:00:00Z' },
        ],
      },
    ]);
    expect(speciIntroducedSinceMetar(c).map((r) => r.tac)).toEqual(['S2', 'S1']);
  });

  it('compares METAR TREND and TAF outlook', () => {
    const metar = 'METAR KJFK 121200Z 31015KT TREND NOSIG =';
    const taf = 'TAF KJFK 121100Z 1212/1312 FM1200 BECMG 1416 02010KT =';
    expect(extractMetarTrendFragment(metar)).toBe('NOSIG');
    expect(extractTafOutlookSnippet(taf)).toMatch(/BECMG/);
    expect(extractTafOutlookSnippet('TAF KJFK 121100Z 1212/1312 FM1200 02010KT')).toBe(
      'FM1200 02010KT',
    );
    expect(
      extractTafOutlookSnippet('TAF KJFK 121100Z 1212/1312 PROB30 TEMPO 1214/1216'),
    ).toMatch(/PROB30/);
    const cmp = compareMetarTrendToTafOutlook(metar, taf);
    expect(cmp.differs).toBe(true);
    expect(compareMetarTrendToTafOutlook(undefined, undefined).differs).toBe(false);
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
    expect(stationHealthFlagVisible('A', [{ band: 'fail' }])).toBe(true);
    expect(stationHealthFlagVisible('A', [{ band: 'ok' }])).toBe(false);
    expect(stationHealthFlagVisible('B', [])).toBe(false);
    expect(stationHealthFlagVisible(undefined, undefined)).toBe(false);
  });

  it('rejects empty TREND and long TAF without change groups', () => {
    expect(extractMetarTrendFragment('METAR KJFK TREND  =')).toBeNull();
    const shortTaf = 'TAF KJFK 121100Z 1212/1312 31015KT';
    expect(extractTafOutlookSnippet(shortTaf)).toBeNull();
    const longTaf = `${shortTaf} ${'9999 '.repeat(12)}`;
    expect(extractTafOutlookSnippet(longTaf)).toMatch(/9999/);
    const clipped = 'TAF KJFK 121100Z 1212/1312 FM1200 ' + 'A'.repeat(200);
    expect(extractTafOutlookSnippet(clipped)?.endsWith('…')).toBe(true);
    expect(
      extractTafOutlookSnippet(
        'TAF KJFK 121100Z 1212/1312 PROB30 TEMPO 1214/1216 3000 BR',
      ),
    ).toMatch(/PROB30/i);
    expect(extractTafOutlookSnippet('TAF KJFK 121100Z 1212/1312 FM1200 32010KT')).toBe(
      'FM1200 32010KT',
    );
    const fragment = 'SAMEOUTLOOK';
    const alignedMetar = `METAR X TREND ${fragment} =`;
    const alignedTaf = `TAF A B C D E F G ${fragment}`;
    expect(compareMetarTrendToTafOutlook(alignedMetar, alignedTaf).differs).toBe(false);
  });

  it('stationClustersFromPlaces mirrors clusterByStation', () => {
    const places = [
      place('metar', 'M', '2026-01-01T10:00:00Z'),
      place('taf', 'T', '2026-01-01T10:00:00Z'),
    ];
    const clusters = stationClustersFromPlaces(places);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.stationKey).toBe('KJFK');
  });
});
