/**
 * Evolve-auto combinatorial matrix (station drill-down helpers).
 * [Corpus: test-matrix] [Corpus: product §F37/F9/F39]
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import {
  compareMetarTrendToTafOutlook,
  latestReportForProduct,
  selectedLayerQueryStationsMode,
  speciIntroducedSinceMetar,
  stationHealthFlagVisible,
} from './liveMapStationDrilldown';
import type { StationCluster } from './liveMapStationCluster';

function cluster(members: LivePlace[]): StationCluster {
  return { stationKey: 'KJFK', latitude: 40, longitude: -73, members };
}

describe('liveMapStationDrilldown matrix', () => {
  it('read/query happy path — stations product query', () => {
    const q = selectedLayerQueryStationsMode(new Set(), ['metar', 'taf', 'sigmet']);
    expect(q).toMatch(/^metar,speci,taf/);
  });

  it('validation pass — health flag rules', () => {
    expect(stationHealthFlagVisible('B', [])).toBe(false);
  });

  it('validation fail — rejects concern via tier1', () => {
    expect(stationHealthFlagVisible('A', [{ band: 'fail' }])).toBe(true);
  });

  it('mutation update — newest report wins', () => {
    const c = cluster([
      {
        place_key: 'KJFK',
        product: 'metar',
        latitude: 40,
        longitude: -73,
        reports: [
          { tac: 'old', observed_at: '2026-01-01T08:00:00Z' },
          { tac: 'new', observed_at: '2026-01-01T12:00:00Z' },
        ],
      },
    ]);
    expect(latestReportForProduct(c, 'metar')?.report.tac).toBe('new');
  });

  it('failure — missing METAR returns null', () => {
    const c = cluster([]);
    expect(latestReportForProduct(c, 'metar')).toBeNull();
  });

  it('success — SPECI since METAR', () => {
    const c = cluster([
      {
        place_key: 'KJFK',
        product: 'metar',
        latitude: 40,
        longitude: -73,
        reports: [{ tac: 'M', observed_at: '2026-01-01T08:00:00Z' }],
      },
      {
        place_key: 'KJFK',
        product: 'speci',
        latitude: 40,
        longitude: -73,
        reports: [{ tac: 'S', observed_at: '2026-01-01T09:00:00Z' }],
      },
    ]);
    expect(speciIntroducedSinceMetar(c)).toHaveLength(1);
  });

  it('success — trend comparison differs', () => {
    const { differs } = compareMetarTrendToTafOutlook(
      'METAR X 121200Z TREND NOSIG =',
      'TAF X 121100Z 1212/1312 BECMG 1214 30010KT =',
    );
    expect(differs).toBe(true);
  });
});
