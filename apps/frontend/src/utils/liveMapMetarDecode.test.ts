/**
 * Plain-language METAR decode for the live map station table (F37).
 */

import { describe, expect, it } from 'vitest';
import {
  LIVE_MAP_DECODE_MISSING,
  cloudText,
  codeHasPrecipitation,
  compassPoint,
  decodeMetarFields,
  formatFeet,
  metarBodyTokens,
  visibilityFromToken,
  visibilityText,
  weatherCodeText,
  windText,
} from './liveMapMetarDecode';

describe('compassPoint', () => {
  it('maps degrees to sixteen points and wraps', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(67)).toBe('ENE');
    expect(compassPoint(360)).toBe('N');
    expect(compassPoint(-90)).toBe('W');
    expect(compassPoint(349)).toBe('N');
  });
});

describe('metarBodyTokens', () => {
  it('stops at remarks and change groups and drops the end sign', () => {
    expect(metarBodyTokens('METAR TTPP 081200Z 09012KT 9999 FEW018 RMK AO2=')).toEqual([
      'METAR',
      'TTPP',
      '081200Z',
      '09012KT',
      '9999',
      'FEW018',
    ]);
    expect(metarBodyTokens('metar x nosig')).toEqual(['METAR', 'X']);
  });
});

describe('windText', () => {
  it('reads calm, variable, steady and gusty wind', () => {
    expect(windText(null)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(
      windText({ directionDeg: 0, speedKt: 0, gustKt: null, variable: false }),
    ).toBe('Calm');
    expect(
      windText({ directionDeg: null, speedKt: 3, gustKt: null, variable: true }),
    ).toBe('Variable 3 kt');
    expect(
      windText({ directionDeg: 70, speedKt: 15, gustKt: 25, variable: false }),
    ).toBe('ENE 15 kt, gusts 25');
  });
});

describe('visibility', () => {
  it('reads metres, NDV, statute miles and fractions', () => {
    expect(visibilityFromToken('9999')).toEqual({ metres: 10_000, plus: true });
    expect(visibilityFromToken('6000NDV')).toEqual({ metres: 6000, plus: false });
    expect(visibilityFromToken('0800')).toEqual({ metres: 800, plus: false });
    expect(visibilityFromToken('P6SM')).toEqual({ metres: 10_000, plus: true });
    expect(visibilityFromToken('10SM')).toEqual({ metres: 16_093, plus: true });
    expect(visibilityFromToken('3SM')).toEqual({ metres: 4828, plus: false });
    expect(visibilityFromToken('1/2SM')).toEqual({ metres: 805, plus: false });
    expect(visibilityFromToken('1/2SM', '1')).toEqual({ metres: 2414, plus: false });
    expect(visibilityFromToken('M1/4SM')).toEqual({ metres: 402, plus: false });
    expect(visibilityFromToken('FEW020')).toBeNull();
    expect(visibilityFromToken('SM')).toEqual({ metres: 0, plus: false });
  });

  it('formats visibility text', () => {
    expect(visibilityText(null)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(visibilityText(10_000, true)).toBe('10 km+');
    expect(visibilityText(16_093)).toBe('16 km');
    expect(visibilityText(6000)).toBe('6 km');
    expect(visibilityText(1500)).toBe('1.5 km');
    expect(visibilityText(800)).toBe('800 m');
  });
});

describe('weatherCodeText', () => {
  it('reads intensity, descriptor and phenomena', () => {
    expect(weatherCodeText('-SHRA')).toBe('light showers of rain');
    expect(weatherCodeText('+TSRAGR')).toBe('heavy thunderstorm with rain and hail');
    expect(weatherCodeText('TS')).toBe('thunderstorm');
    expect(weatherCodeText('VCFG')).toBe('nearby fog');
    expect(weatherCodeText('REDZ')).toBe('recent drizzle');
    expect(weatherCodeText('BR')).toBe('mist');
    expect(weatherCodeText('FZFG')).toBe('freezing fog');
  });

  it('flags precipitation pairs only', () => {
    expect(codeHasPrecipitation('-SHRA')).toBe(true);
    expect(codeHasPrecipitation('BR')).toBe(false);
    expect(codeHasPrecipitation('Q1013')).toBe(false);
  });

  it('rejects tokens that are not weather', () => {
    expect(weatherCodeText('Q1013')).toBeNull();
    expect(weatherCodeText('-')).toBeNull();
    expect(weatherCodeText('')).toBeNull();
    expect(weatherCodeText('VC')).toBeNull();
  });
});

describe('cloudText', () => {
  it('lists layers with convective kinds and vertical visibility', () => {
    expect(cloudText([], null)).toBe(LIVE_MAP_DECODE_MISSING);
    expect(cloudText([], 200)).toBe('Sky obscured, vertical visibility 200 ft');
    expect(
      cloudText(
        [
          { amount: 'FEW', baseFt: 1800, convective: null },
          { amount: 'SCT', baseFt: 3000, convective: 'CB' },
          { amount: 'BKN', baseFt: 12_000, convective: 'TCU' },
        ],
        null,
      ),
    ).toBe(
      'Few 1 800 ft, scattered 3 000 ft cumulonimbus, broken 12 000 ft towering cumulus',
    );
    expect(formatFeet(500)).toBe('500 ft');
  });
});

describe('decodeMetarFields', () => {
  it('decodes a full METAR body', () => {
    const decoded = decodeMetarFields(
      'METAR TTPP 081200Z 07015G25KT 6000 -SHRA FEW018 SCT030 BKN100 28/24 Q1012 TEMPO 3000 TSRA=',
    );
    expect(decoded.wind).toBe('ENE 15 kt, gusts 25');
    expect(decoded.windSpeedKt).toBe(15);
    expect(decoded.windGustKt).toBe(25);
    expect(decoded.windDirectionDeg).toBe(70);
    expect(decoded.visibility).toBe('6 km');
    expect(decoded.visibilityM).toBe(6000);
    expect(decoded.weather).toBe('Light showers of rain');
    expect(decoded.weatherCodes).toEqual(['-SHRA']);
    expect(decoded.hasPrecipitation).toBe(true);
    expect(decoded.hasThunderstorm).toBe(false);
    expect(decoded.cloud).toBe('Few 1 800 ft, scattered 3 000 ft, broken 10 000 ft');
    expect(decoded.ceilingFt).toBe(10_000);
    expect(decoded.temperature).toBe('28 / 24 °C');
    expect(decoded.temperatureC).toBe(28);
    expect(decoded.dewPointC).toBe(24);
    expect(decoded.qnh).toBe('1012 hPa');
    expect(decoded.qnhHpa).toBe(1012);
    expect(decoded.cavok).toBe(false);
  });

  it('decodes CAVOK, calm wind, cold temperatures and altimeter', () => {
    const decoded = decodeMetarFields(
      'METAR EGLL 081200Z 00000KT CAVOK M02/M05 A2992 NOSIG',
    );
    expect(decoded.wind).toBe('Calm');
    expect(decoded.visibility).toBe('10 km+');
    expect(decoded.weather).toBe('No significant weather');
    expect(decoded.cloud).toBe('CAVOK');
    expect(decoded.ceilingFt).toBeNull();
    expect(decoded.temperature).toBe('-2 / -5 °C');
    expect(decoded.qnh).toBe('1013 hPa');
    expect(decoded.cavok).toBe(true);
  });

  it('reads vertical visibility, missing dew point and thunderstorm', () => {
    const decoded = decodeMetarFields(
      'SPECI MZBZ 081215Z VRB03KT 0400 +TSRA VV002 27/// Q1009',
    );
    expect(decoded.wind).toBe('Variable 3 kt');
    expect(decoded.visibility).toBe('400 m');
    expect(decoded.weather).toBe('Heavy thunderstorm with rain');
    expect(decoded.hasThunderstorm).toBe(true);
    expect(decoded.cloud).toBe('Sky obscured, vertical visibility 200 ft');
    expect(decoded.ceilingFt).toBe(200);
    expect(decoded.temperature).toBe(`27 / ${LIVE_MAP_DECODE_MISSING} °C`);
    expect(decoded.dewPointC).toBeNull();
  });

  it('reads no-cloud codes and statute miles with a whole-mile prefix', () => {
    const decoded = decodeMetarFields(
      'METAR KJFK 081251Z 27010KT 1 1/2SM BR SKC 10/08 A3001',
    );
    expect(decoded.visibility).toBe('2.4 km');
    expect(decoded.cloud).toBe('No cloud');
    expect(decoded.weather).toBe('Mist');
    expect(decoded.hasPrecipitation).toBe(false);
  });

  it('keeps the first visibility, ignores the time group and reports misses', () => {
    const decoded = decodeMetarFields('METAR XXXX 081200Z 2000 1200NW NSC FEW020');
    expect(decoded.visibilityM).toBe(2000);
    expect(decoded.cloud).toBe('Few 2 000 ft');
    expect(decoded.weather).toBe('No significant weather');
    const empty = decodeMetarFields('');
    expect(empty.wind).toBe(LIVE_MAP_DECODE_MISSING);
    expect(empty.visibility).toBe(LIVE_MAP_DECODE_MISSING);
    expect(empty.weather).toBe(LIVE_MAP_DECODE_MISSING);
    expect(empty.cloud).toBe(LIVE_MAP_DECODE_MISSING);
    expect(empty.temperature).toBe(LIVE_MAP_DECODE_MISSING);
    expect(empty.qnh).toBe(LIVE_MAP_DECODE_MISSING);
  });

  it('decodes a TAF body the same way', () => {
    const decoded = decodeMetarFields('27010KT P6SM FEW050 OVC250CB');
    expect(decoded.wind).toBe('W 10 kt');
    expect(decoded.visibility).toBe('10 km+');
    expect(decoded.cloud).toBe('Few 5 000 ft, overcast 25 000 ft cumulonimbus');
    expect(decoded.ceilingFt).toBe(25_000);
  });
});
