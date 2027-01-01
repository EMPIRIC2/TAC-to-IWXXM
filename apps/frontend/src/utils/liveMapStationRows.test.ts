/**
 * Station table rows (F37).
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import {
  LIVE_MAP_FLAG_CHANGE,
  LIVE_MAP_FLAG_NIL,
  LIVE_MAP_FLAG_SPECI,
  LIVE_MAP_FLAG_TAF_AMD,
  newestObservation,
  rowFlags,
  speciInLastHour,
  stationDisplayName,
} from './liveMapStationRows';

const NOW = Date.parse('2026-12-08T13:00:00Z');

function place(
  product: string,
  tac: string,
  observedAt: string,
  placeKey = 'TTPP',
): LivePlace {
  return {
    place_key: placeKey,
    product,
    latitude: 10.6,
    longitude: -61.3,
    geometry: { kind: 'point' },
    reports: [{ observed_at: observedAt, tac }],
  };
}

const METAR = place(
  'metar',
  'METAR TTPP 081200Z 09012KT 9999 FEW018 28/24 Q1012 NOSIG=',
  '2026-12-08T12:00:00Z',
);
const SPECI = place(
  'speci',
  'SPECI TTPP 081230Z 09025G35KT 2000 TSRA BKN010 27/24 Q1010 TEMPO 1000=',
  '2026-12-08T12:30:00Z',
);
const TAF = place(
  'taf',
  'TAF AMD TTPP 081100Z 0812/0912 09012KT 9999 FEW018=',
  '2026-12-08T11:00:00Z',
);

describe('newestObservation', () => {
  it('prefers the newer of METAR and SPECI', () => {
    const [cluster] = [
      { stationKey: 'TTPP', latitude: 0, longitude: 0, members: [METAR, SPECI] },
    ];
    expect(newestObservation(cluster!).product).toBe('speci');
    const older = place('speci', 'SPECI TTPP 081130Z', '2026-12-08T11:30:00Z');
    expect(
      newestObservation({
        stationKey: 'TTPP',
        latitude: 0,
        longitude: 0,
        members: [METAR, older],
      }).product,
    ).toBe('metar');
    expect(
      newestObservation({
        stationKey: 'TTPP',
        latitude: 0,
        longitude: 0,
        members: [SPECI],
      }).product,
    ).toBe('speci');
    expect(
      newestObservation({
        stationKey: 'TTPP',
        latitude: 0,
        longitude: 0,
        members: [METAR],
      }).product,
    ).toBe('metar');
    expect(
      newestObservation({
        stationKey: 'TTPP',
        latitude: 0,
        longitude: 0,
        members: [TAF],
      }),
    ).toEqual({ report: null, product: null });
  });
});

describe('stationDisplayName', () => {
  it('uses the airport name, then an empty string for unknown stations', () => {
    expect(stationDisplayName('KJFK')).toMatch(/Kennedy/i);
    expect(stationDisplayName('ZZZZ')).toBe('');
  });
});

describe('rowFlags', () => {
  it('lists SPECI, change group, TAF AMD and NIL', () => {
    expect(rowFlags('speci', SPECI.reports[0]?.tac, TAF.reports[0]?.tac)).toEqual([
      LIVE_MAP_FLAG_SPECI,
      LIVE_MAP_FLAG_CHANGE,
      LIVE_MAP_FLAG_TAF_AMD,
    ]);
    expect(rowFlags('metar', METAR.reports[0]?.tac, undefined)).toEqual([]);
    expect(rowFlags(null, undefined, 'TAF TTPP 081100Z NIL=')).toEqual([
      LIVE_MAP_FLAG_NIL,
    ]);
    expect(rowFlags('metar', 'METAR TTPP 081200Z NIL=', undefined)).toEqual([
      LIVE_MAP_FLAG_NIL,
    ]);
  });
});

describe('speciInLastHour', () => {
  it('checks the newest SPECI age', () => {
    const cluster = { stationKey: 'TTPP', latitude: 0, longitude: 0, members: [SPECI] };
    expect(speciInLastHour(cluster, NOW)).toBe(true);
    expect(speciInLastHour(cluster, NOW + 3_600_000)).toBe(false);
    expect(speciInLastHour({ ...cluster, members: [METAR] }, NOW)).toBe(false);
    const bad = place('speci', 'SPECI', 'not-a-time');
    expect(speciInLastHour({ ...cluster, members: [bad] }, NOW)).toBe(false);
  });
});
