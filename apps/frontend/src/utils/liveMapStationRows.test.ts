/**
 * Station table rows (F37).
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import { LIVE_MAP_DECODE_MISSING, type DecodedMetar } from './liveMapMetarDecode';
import {
  LIVE_MAP_FLAG_CHANGE,
  LIVE_MAP_FLAG_NIL,
  LIVE_MAP_FLAG_SPECI,
  LIVE_MAP_FLAG_TAF_AMD,
  buildStationRows,
  newestObservation,
  rowFlags,
  speciInLastHour,
  stationDisplayName,
  type StationRow,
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

describe('buildStationRows', () => {
  it('builds one row per station with decoded fields', () => {
    const rows = buildStationRows(
      [
        METAR,
        SPECI,
        TAF,
        place(
          'metar',
          'METAR MZBZ 081200Z 00000KT CAVOK 30/20 Q1011',
          '2026-12-08T10:00:00Z',
          'MZBZ',
        ),
        {
          ...place('sigmet', 'SIGMET', '2026-12-08T12:00:00Z', 'TTZP'),
          geometry: { kind: 'polygon', coordinates: [] },
        },
      ],
      NOW,
      new Map([
        [
          'TTPP',
          {
            icao: 'TTPP',
            grade: 'B',
            metarAvailabilityNumerator: 5,
            metarAvailabilityDenominator: 6,
          },
        ],
      ]),
    );
    expect(rows.map((row) => row.icao)).toEqual(['TTPP', 'MZBZ']);
    const ttpp = rows[0] as StationRow;
    const mzbz = rows[1] as StationRow;
    expect(ttpp.observationProduct).toBe('speci');
    expect((ttpp.decoded as DecodedMetar).wind).toBe('E 25 kt, gusts 35');
    expect(ttpp.age).toEqual({ text: '30 min', stale: false, minutes: 30 });
    expect(ttpp.flags).toEqual([
      LIVE_MAP_FLAG_SPECI,
      LIVE_MAP_FLAG_CHANGE,
      LIVE_MAP_FLAG_TAF_AMD,
    ]);
    expect(ttpp.trend).toBe('Temporarily: 1 km');
    expect(ttpp.taf.status).toBe('in-force');
    expect(ttpp.agree).toBe('Wind');
    expect(ttpp.nextTaf).toBe('17:00Z \u00b7 in 4 h');
    expect(ttpp.grade).toBe('B');
    expect(ttpp.speciInLastHour).toBe(true);
    expect(mzbz.grade).toBeNull();
    expect(mzbz.observedMs).toBe(Date.parse('2026-12-08T10:00:00Z'));
    expect(mzbz.age.stale).toBe(true);
    expect(mzbz.taf.status).toBe('none');
    expect(mzbz.agree).toBe(LIVE_MAP_DECODE_MISSING);
    expect(mzbz.nextTaf).toBe(LIVE_MAP_DECODE_MISSING);
  });

  it('handles a station with only a TAF and unreadable stamps', () => {
    const rows = buildStationRows(
      [TAF, place('metar', 'METAR TTPP 081200Z 09012KT', 'bad-stamp', 'MKJP')],
      NOW,
    );
    const tafOnly = rows[0] as StationRow;
    const badStamp = rows[1] as StationRow;
    expect(tafOnly.decoded).toBeNull();
    expect(tafOnly.observedMs).toBeNull();
    expect(tafOnly.age.text).toBe(LIVE_MAP_DECODE_MISSING);
    expect((tafOnly.tafReport as { tac: string }).tac).toContain('TAF AMD');
    expect(badStamp.observedMs).toBeNull();
    expect((badStamp.decoded as DecodedMetar).wind).toBe('E 12 kt');
  });
});
