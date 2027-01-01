/**
 * Evolve-auto combinatorial matrix (station drill-down helpers).
 * [Corpus: test-matrix] [Corpus: product §F37/F9/F39]
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import {
  compareMetarTrendToTafOutlook,
  latestReportForProduct,
} from './liveMapStationDrilldown';
import type { StationCluster } from './liveMapStationCluster';

function cluster(members: LivePlace[]): StationCluster {
  return { stationKey: 'KJFK', latitude: 40, longitude: -73, members };
}

describe('liveMapStationDrilldown matrix', () => {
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

  it('success — trend comparison differs', () => {
    const { differs } = compareMetarTrendToTafOutlook(
      'METAR X 121200Z TREND NOSIG =',
      'TAF X 121100Z 1212/1312 BECMG 1214 30010KT =',
    );
    expect(differs).toBe(true);
  });
});
