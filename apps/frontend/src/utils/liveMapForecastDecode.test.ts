/**
 * TAF in force, trend, age and schedule helpers for the live map table (F37).
 */

import { describe, expect, it } from 'vitest';
import { LIVE_MAP_DECODE_MISSING, decodeMetarFields } from './liveMapMetarDecode';
import {
  LIVE_MAP_TAF_EXPIRED,
  LIVE_MAP_TAF_NOT_STARTED,
  LIVE_MAP_TREND_NOSIG,
  extractMetarChangeGroup,
  forecastLine,
  forecastTokenKinds,
  mergeForecastTokens,
  nextTafText,
  observationAgeText,
  splitTafSegments,
  tafInForce,
  trendText,
} from './liveMapForecastDecode';
import { agreementText } from './liveMapForecastAgree';

const ISSUED = '2026-12-08T11:00:00Z';
const TAF =
  'TAF TTPP 081100Z 0812/0912 09012KT 9999 FEW018 TEMPO 0814/0818 4000 SHRA BKN014 BECMG 0818/0820 06008KT FM090300 VRB03KT 6000 BR NSC PROB30 TEMPO 0906/0909 2000 BR=';

describe('splitTafSegments', () => {
  it('splits base, TEMPO, BECMG, FM and PROB groups with periods', () => {
    const segments = splitTafSegments(TAF, ISSUED);
    expect(segments.map((segment) => segment.kind)).toEqual([
      'base',
      'TEMPO',
      'BECMG',
      'FM',
      'PROB',
    ]);
    expect(segments[0]?.tokens).toEqual(['09012KT', '9999', 'FEW018']);
    expect(segments[0]?.fromMs).toBe(Date.parse('2026-12-08T12:00:00Z'));
    expect(segments[1]?.fromMs).toBe(Date.parse('2026-12-08T14:00:00Z'));
    expect(segments[1]?.toMs).toBe(Date.parse('2026-12-08T18:00:00Z'));
    expect(segments[3]?.fromMs).toBe(Date.parse('2026-12-09T03:00:00Z'));
    expect(segments[3]?.tokens).toEqual(['VRB03KT', '6000', 'BR', 'NSC']);
    expect(segments[4]?.probability).toBe(30);
    expect(segments[4]?.tokens).toEqual(['2000', 'BR']);
  });

  it('drops an empty base and keeps odd tokens on a group that has its period', () => {
    expect(splitTafSegments('TAF TTPP 081100Z NIL=', ISSUED)).toEqual([]);
    const segments = splitTafSegments(
      'TAF TTPP 081100Z 0812/0912 09012KT TEMPO 0814/0818 0815/0819 4000',
      ISSUED,
    );
    expect(segments[1]?.tokens).toEqual(['0815/0819', '4000']);
  });

  it('ignores FM and periods when the issue stamp is unreadable', () => {
    const segments = splitTafSegments(
      'TAF TTPP 0812/0912 09012KT FM081500 25010KT',
      'bad',
    );
    expect(segments).toHaveLength(1);
    expect(segments[0]?.tokens).toEqual([
      '0812/0912',
      '09012KT',
      'FM081500',
      '25010KT',
    ]);
    expect(segments[0]?.fromMs).toBeNull();
  });
});

describe('tafInForce', () => {
  it('returns none without a TAF or without validity', () => {
    expect(tafInForce(undefined, ISSUED, Date.now()).status).toBe('none');
    expect(tafInForce(TAF, undefined, Date.now()).status).toBe('none');
    expect(tafInForce('TAF TTPP 081100Z 09012KT', ISSUED, Date.now()).text).toBe(
      LIVE_MAP_DECODE_MISSING,
    );
  });

  it('reports not started and expired', () => {
    expect(tafInForce(TAF, ISSUED, Date.parse('2026-12-08T11:30:00Z')).text).toBe(
      LIVE_MAP_TAF_NOT_STARTED,
    );
    expect(tafInForce(TAF, ISSUED, Date.parse('2026-12-09T12:00:00Z')).text).toBe(
      LIVE_MAP_TAF_EXPIRED,
    );
  });

  it('uses the base forecast before any change group', () => {
    const result = tafInForce(TAF, ISSUED, Date.parse('2026-12-08T13:00:00Z'));
    expect(result.status).toBe('in-force');
    expect(result.text).toBe('E 12 kt, 10 km+, Few 1 800 ft');
    expect(result.temporary).toBeNull();
  });

  it('appends an active TEMPO', () => {
    const result = tafInForce(TAF, ISSUED, Date.parse('2026-12-08T15:00:00Z'));
    expect(result.text).toBe(
      'E 12 kt, 10 km+, Few 1 800 ft; temporarily 4 km, showers of rain, Broken 1 400 ft',
    );
    expect(result.temporary?.hasPrecipitation).toBe(true);
  });

  it('applies BECMG after its period and FM from its time', () => {
    const becoming = tafInForce(TAF, ISSUED, Date.parse('2026-12-08T21:00:00Z'));
    expect(becoming.decoded?.wind).toBe('ENE 8 kt');
    const from = tafInForce(TAF, ISSUED, Date.parse('2026-12-09T04:00:00Z'));
    expect(from.decoded?.wind).toBe('Variable 3 kt');
    expect(from.text).toBe('Variable 3 kt, 6 km, mist, No cloud');
  });

  it('ignores a BECMG without a period', () => {
    const result = tafInForce(
      'TAF TTPP 081100Z 0812/0912 09012KT 9999 FEW018 BECMG 06008KT',
      ISSUED,
      Date.parse('2026-12-08T21:00:00Z'),
    );
    expect(result.decoded?.wind).toBe('E 12 kt');
  });
});

describe('mergeForecastTokens', () => {
  it('replaces changed elements and keeps the rest', () => {
    expect(forecastTokenKinds('CAVOK')).toEqual(new Set(['vis', 'wx', 'cloud']));
    expect(forecastTokenKinds('VV002')).toEqual(new Set(['cloud']));
    expect(forecastTokenKinds('NSC')).toEqual(new Set(['cloud']));
    expect(forecastTokenKinds('WS020/27045KT')).toEqual(new Set(['other']));
    expect(
      mergeForecastTokens(['09012KT', '9999', '-RA', 'FEW018'], ['06008KT']),
    ).toEqual(['9999', '-RA', 'FEW018', '06008KT']);
    expect(mergeForecastTokens(['09012KT', 'CAVOK'], ['4000', 'BR'])).toEqual([
      '09012KT',
      '4000',
      'BR',
    ]);
    expect(mergeForecastTokens(['09012KT', '4000', 'BR', 'BKN010'], ['CAVOK'])).toEqual(
      ['09012KT', 'CAVOK'],
    );
  });
});

describe('forecastLine', () => {
  it('skips missing fields and lower-cases the weather', () => {
    expect(forecastLine(decodeMetarFields(''))).toBe(LIVE_MAP_DECODE_MISSING);
    expect(forecastLine(decodeMetarFields('4000 -RA'))).toBe('4 km, light rain');
  });
});

describe('trend', () => {
  it('extracts the change group ahead of remarks', () => {
    expect(
      extractMetarChangeGroup(
        'METAR TTPP 081200Z 09012KT 9999 FEW018 NOSIG RMK A2992=',
      ),
    ).toBe('NOSIG');
    expect(
      extractMetarChangeGroup('METAR TTPP 081200Z 09012KT 9999 TREND TEMPO 4000 SHRA'),
    ).toBe('TEMPO 4000 SHRA');
    expect(
      extractMetarChangeGroup('METAR TTPP 081200Z 09012KT 9999 RMK TEMPO'),
    ).toBeNull();
  });

  it('writes the trend in plain words', () => {
    expect(trendText(undefined)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(trendText('METAR TTPP 081200Z 09012KT 9999 FEW018')).toBe(
      LIVE_MAP_DECODE_MISSING,
    );
    expect(trendText('METAR TTPP 081200Z 09012KT 9999 FEW018 NOSIG')).toBe(
      LIVE_MAP_TREND_NOSIG,
    );
    expect(
      trendText(
        'METAR TTPP 081200Z 09012KT 9999 FEW018 TEMPO FM1230 4000 SHRA BECMG 25015KT',
      ),
    ).toBe('Temporarily: 4 km, showers of rain; Becoming: WSW 15 kt');
  });
});

describe('observationAgeText', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  it('formats minutes and hours and flags stale reports', () => {
    expect(observationAgeText(undefined, now)).toEqual({
      text: LIVE_MAP_DECODE_MISSING,
      stale: false,
      minutes: null,
    });
    expect(observationAgeText('2026-12-08T11:48:00Z', now)).toEqual({
      text: '12 min',
      stale: false,
      minutes: 12,
    });
    expect(observationAgeText('2026-12-08T11:00:00Z', now)).toEqual({
      text: '1 h',
      stale: false,
      minutes: 60,
    });
    expect(observationAgeText('2026-12-08T09:55:00Z', now)).toEqual({
      text: '2 h 05 min',
      stale: true,
      minutes: 125,
    });
    expect(observationAgeText('2026-12-08T12:30:00Z', now).text).toBe('0 min');
  });
});

describe('nextTafText', () => {
  it('schedules the next issue six hours after the last one', () => {
    const now = Date.parse('2026-12-08T15:40:00Z');
    expect(nextTafText(undefined, now)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(nextTafText(ISSUED, now)).toBe('17:00Z · in 1 h 20 min');
    expect(nextTafText('2026-12-08T09:40:00Z', now)).toBe('15:40Z · in 0 min');
    expect(nextTafText('2026-12-08T08:00:00Z', now)).toBe(
      '14:00Z · overdue 1 h 40 min',
    );
    expect(nextTafText('2026-12-08T09:00:00Z', now)).toBe('15:00Z · overdue 40 min');
    expect(nextTafText('2026-12-08T07:40:00Z', now)).toBe('13:40Z · overdue 2 h');
  });
});

describe('agreementText', () => {
  const now = Date.parse('2026-12-08T13:00:00Z');
  const inForce = tafInForce(TAF, ISSUED, now);
  it('returns a dash when either side is missing', () => {
    expect(agreementText(null, inForce, false)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(
      agreementText(
        decodeMetarFields('09012KT 9999 FEW018'),
        tafInForce(undefined, undefined, now),
        false,
      ),
    ).toBe(LIVE_MAP_DECODE_MISSING);
  });

  it('names the first differing field, then falls back to the trend compare', () => {
    expect(
      agreementText(decodeMetarFields('09012KT 9999 FEW018'), inForce, false),
    ).toBe('✓');
    expect(agreementText(decodeMetarFields('09012KT 9999 FEW018'), inForce, true)).toBe(
      'differs',
    );
    expect(
      agreementText(decodeMetarFields('09030KT 9999 FEW018'), inForce, false),
    ).toBe('Wind');
    expect(
      agreementText(decodeMetarFields('27012KT 9999 FEW018'), inForce, false),
    ).toBe('Wind');
    expect(
      agreementText(decodeMetarFields('09012KT 3000 FEW018'), inForce, false),
    ).toBe('Vis');
    expect(
      agreementText(decodeMetarFields('09012KT 9999 OVC008'), inForce, false),
    ).toBe('Cloud');
    expect(
      agreementText(decodeMetarFields('VRB12KT 9999 FEW018'), inForce, false),
    ).toBe('✓');
    expect(agreementText(decodeMetarFields('9999 FEW018'), inForce, false)).toBe('✓');
    const calmTaf = tafInForce(
      'TAF TTPP 081100Z 0812/0912 00000KT 9999 FEW018',
      ISSUED,
      now,
    );
    expect(
      agreementText(decodeMetarFields('18002KT 9999 FEW018'), calmTaf, false),
    ).toBe('✓');
    const variableTaf = tafInForce(
      'TAF TTPP 081100Z 0812/0912 VRB05KT 9999 FEW018',
      ISSUED,
      now,
    );
    expect(
      agreementText(decodeMetarFields('18005KT 9999 FEW018'), variableTaf, false),
    ).toBe('✓');
  });
});
