/**
 * METAR decode metrics — evolve-auto test matrix (F9).
 */

import { describe, it, expect } from 'vitest';
import { isMetarFamilyProduct, metarMetricsFromSegments } from './metarDecodeMetrics';

const KJFK_ROWS = [
  { start: 0, end: 5, code: 'METAR', explanation: 'Report type' },
  { start: 6, end: 10, code: 'KJFK', explanation: 'Station KJFK' },
  { start: 11, end: 18, code: '121251Z', explanation: 'on day 12 at 12:51 UTC' },
  { start: 19, end: 26, code: '18004KT', explanation: 'Wind from 180° at 4 kt' },
  { start: 27, end: 31, code: '10SM', explanation: 'Visibility 10 statute miles' },
  {
    start: 32,
    end: 38,
    code: 'FEW250',
    explanation: 'Few clouds at 25,000 ft',
  },
  {
    start: 39,
    end: 44,
    code: '24/18',
    explanation: 'Temperature 24 °C, dewpoint 18 °C',
  },
  { start: 45, end: 50, code: 'A3011', explanation: 'Altimeter 30.11 inHg (1021 hPa)' },
];

describe('metarDecodeMetrics', () => {
  it('S — isMetarFamilyProduct accepts METAR and SPECI only', () => {
    expect(isMetarFamilyProduct('METAR')).toBe(true);
    expect(isMetarFamilyProduct('SPECI')).toBe(true);
    expect(isMetarFamilyProduct('  metar ')).toBe(true);
    expect(isMetarFamilyProduct('TAF')).toBe(false);
    expect(isMetarFamilyProduct('')).toBe(false);
    expect(isMetarFamilyProduct(undefined)).toBe(false);
  });

  it('S / read happy path — extracts wind, visibility, sky, temperature, pressure', () => {
    const metrics = metarMetricsFromSegments(KJFK_ROWS);
    expect(metrics.map((m) => m.kind)).toEqual([
      'wind',
      'visibility',
      'sky',
      'temperature',
      'pressure',
    ]);
    expect(metrics[0]?.windDegrees).toBe(180);
    expect(metrics[1]?.primary).toBe('10');
    expect(metrics[2]?.secondary).toMatch(/25,000 ft/);
    expect(metrics[3]?.primary).toBe('24°C');
    expect(metrics[4]?.primary).toBe('30.11');
  });

  it('F — empty segments yield no chart metrics', () => {
    expect(metarMetricsFromSegments([])).toEqual([]);
  });

  it('V+ — variable wind keeps null degrees (validation success for VRB)', () => {
    const rows = [
      {
        start: 0,
        end: 7,
        code: 'VRB03KT',
        explanation: 'Wind variable at 3 kt',
      },
    ];
    const wind = metarMetricsFromSegments(rows).find((m) => m.kind === 'wind');
    expect(wind?.windDegrees).toBeNull();
  });

  it('V− — non-METAR-looking rows are ignored without throwing', () => {
    const rows = [
      { start: 0, end: 3, code: 'TAF', explanation: 'Terminal aerodrome forecast' },
    ];
    expect(metarMetricsFromSegments(rows)).toEqual([]);
  });

  it('V+ — CAVOK visibility and QNH-only pressure paths', () => {
    const cavok = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'CAVOK',
        explanation: 'Ceiling and visibility OK',
      },
    ]);
    expect(cavok[0]?.primary).toBe('CAVOK');
    expect(cavok[0]?.barPercent).toBe(100);

    const qnh = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'Q1013',
        explanation: 'Altimeter 1013 hPa',
      },
    ]);
    expect(qnh[0]?.primary).toBe('1013 hPa');
  });

  it('V+ — metric visibility uses metres when explanation has m suffix', () => {
    const vis = metarMetricsFromSegments([
      {
        start: 0,
        end: 4,
        code: '9999',
        explanation: 'Visibility 5000 m',
      },
    ]);
    expect(vis[0]?.barPercent).toBe(50);
  });

  it('F — visibility segment without numeric parse leaves bar unset', () => {
    const vis = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: '1/2',
        explanation: 'Visibility reduced, no numeric scale',
      },
    ]);
    expect(vis[0]?.barPercent).toBeUndefined();
  });

  it('V+ — clear sky layer uses zero ceiling bar', () => {
    const sky = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'CLR',
        explanation: 'Clear below 12,000 ft',
      },
    ]);
    expect(sky[0]?.barPercent).toBe(0);
    expect(sky[0]?.secondary).toMatch(/no ceiling/i);
  });

  it('V+ — altimeter inHg without hPa uses inHg secondary', () => {
    const pressure = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'A2992',
        explanation: 'Altimeter 29.92 inHg',
      },
    ]);
    expect(pressure[0]?.secondary).toBe('inHg');
    expect(pressure[0]?.barPercent).toBeGreaterThan(0);
  });

  it('F — temperature row without dewpoint keeps explanation primary', () => {
    const temp = metarMetricsFromSegments([
      {
        start: 0,
        end: 4,
        code: '24/18',
        explanation: 'Temperature 24 °C only',
      },
    ]);
    expect(temp[0]?.primary).toBe('Temperature 24 °C only');
    expect(temp[0]?.barPercent).toBeUndefined();
  });

  it('V+ — classifies wind from kt in explanation when code is non-standard', () => {
    const wind = metarMetricsFromSegments([
      {
        start: 0,
        end: 4,
        code: 'CALM',
        explanation: 'Wind calm at 5 kt',
      },
    ]);
    expect(wind[0]?.kind).toBe('wind');
  });

  it('F — wind mention without kt is not treated as a wind metric', () => {
    expect(
      metarMetricsFromSegments([
        { start: 0, end: 5, code: 'WSHFT', explanation: 'Wind shift on runway' },
      ]),
    ).toEqual([]);
  });

  it('V+ — sky cloud deck sets ceiling bar from ft parser', () => {
    const sky = metarMetricsFromSegments([
      {
        start: 0,
        end: 6,
        code: 'BKN015',
        explanation: 'Broken clouds at 1,500 ft',
      },
    ]);
    expect(sky[0]?.secondary).toBe('1,500 ft');
    expect(sky[0]?.barPercent).toBe(5);
  });

  it('F — non-numeric inHg token leaves bar unset via loose parse only', () => {
    const pressure = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'A----',
        explanation: 'Altimeter not-a-number inHg',
      },
    ]);
    expect(pressure[0]?.primary).toBe('not-a-number');
    expect(pressure[0]?.barPercent).toBeUndefined();
  });

  it('M update — keeps first wind metric when duplicate wind tokens appear', () => {
    const metrics = metarMetricsFromSegments([
      { start: 0, end: 7, code: '18004KT', explanation: 'Wind from 180° at 4 kt' },
      { start: 8, end: 15, code: '20008KT', explanation: 'Wind from 200° at 8 kt' },
    ]);
    expect(metrics.filter((m) => m.kind === 'wind')).toHaveLength(1);
    expect(metrics[0]?.windDegrees).toBe(180);
  });

  it('M update — replaces first wind metric when segments change', () => {
    const calm = metarMetricsFromSegments([
      {
        start: 0,
        end: 7,
        code: '00000KT',
        explanation: 'Wind calm',
      },
    ]);
    expect(calm[0]?.kind).toBe('wind');
    const gust = metarMetricsFromSegments([
      {
        start: 0,
        end: 10,
        code: '24012G22KT',
        explanation: 'Wind from 240° at 12 kt, gusting to 22 kt',
      },
    ]);
    expect(gust[0]?.windDegrees).toBe(240);
  });

  it('V+ — loose inHg token when structured altimeter regex misses', () => {
    const pressure = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'A3020',
        explanation: 'Setting A3020 inHg',
      },
    ]);
    expect(pressure[0]?.primary).toBe('A3020');
    expect(pressure[0]?.secondary).toBe('inHg');
  });

  it('F — sky explanation without height leaves bar unset', () => {
    const sky = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'SCT',
        explanation: 'Scattered clouds in the area',
      },
    ]);
    expect(sky[0]?.kind).toBe('sky');
    expect(sky[0]?.barPercent).toBeUndefined();
  });

  it('V+ — classifies visibility from SM token code', () => {
    const vis = metarMetricsFromSegments([
      {
        start: 0,
        end: 4,
        code: 'P6SM',
        explanation: 'Visibility plus six statute miles',
      },
    ]);
    expect(vis[0]?.kind).toBe('visibility');
  });

  it('V+ — normalizes spaced wind token before classify', () => {
    const wind = metarMetricsFromSegments([
      {
        start: 0,
        end: 9,
        code: '180 04KT',
        explanation: 'Wind steady',
      },
    ]);
    expect(wind[0]?.kind).toBe('wind');
    expect(wind[0]?.windDegrees).toBe(180);
  });

  it('V+ — clear sky phrasing without ft uses zero ceiling bar', () => {
    const sky = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'NSC',
        explanation: 'No significant cloud',
      },
    ]);
    expect(sky[0]?.barPercent).toBeUndefined();
  });

  it('V+ — wind classifies from KT token without wind keyword', () => {
    const wind = metarMetricsFromSegments([
      {
        start: 0,
        end: 7,
        code: '18004KT',
        explanation: 'From 180 degrees at 4',
      },
    ]);
    expect(wind[0]?.kind).toBe('wind');
  });

  it('V+ — classifies visibility from explanation when code is non-standard', () => {
    const vis = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'VIS',
        explanation: 'Visibility 3 statute miles',
      },
    ]);
    expect(vis[0]?.primary).toBe('3');
  });

  it('V+ — classifies sky from ceiling explanation text', () => {
    const sky = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'CLD',
        explanation: 'Broken ceiling at 2,500 ft',
      },
    ]);
    expect(sky[0]?.secondary).toBe('2,500 ft');
  });

  it('V+ — classifies temperature from explanation text', () => {
    const temp = metarMetricsFromSegments([
      {
        start: 0,
        end: 4,
        code: 'TMP',
        explanation: 'Temperature 12 °C, dewpoint 8 °C',
      },
    ]);
    expect(temp[0]?.primary).toBe('12°C');
  });

  it('V+ — classifies pressure from QNH explanation text', () => {
    const pressure = metarMetricsFromSegments([
      {
        start: 0,
        end: 3,
        code: 'QNH',
        explanation: 'QNH 1019 hPa',
      },
    ]);
    expect(pressure[0]?.primary).toBe('1019 hPa');
  });

  it('F — pressure token without parseable altimeter text keeps explanation primary', () => {
    const pressure = metarMetricsFromSegments([
      {
        start: 0,
        end: 5,
        code: 'A3011',
        explanation: 'Station altimeter report',
      },
    ]);
    expect(pressure[0]?.primary).toBe('Station altimeter report');
    expect(pressure[0]?.barPercent).toBeUndefined();
  });
});
