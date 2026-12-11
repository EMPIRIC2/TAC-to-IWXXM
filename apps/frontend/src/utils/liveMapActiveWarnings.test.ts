/**
 * Active warnings strip helpers (F37).
 */

import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import { productLabel } from './liveMapPaint';
import {
  LIVE_MAP_WARNING_SILENT,
  activeWarningCards,
  hoursLeftText,
  silentStationCards,
  validToClock,
  warningCardFor,
  warningSummary,
  warningTitle,
  warningsCountText,
} from './liveMapActiveWarnings';

const NOW = Date.parse('2026-12-08T13:00:00Z');

function area(
  product: string,
  tac: string,
  placeKey: string,
  validTo?: string,
): LivePlace {
  return {
    place_key: placeKey,
    product,
    latitude: 12,
    longitude: -62,
    geometry: { kind: 'polygon', coordinates: [[12, -62]] },
    reports: [
      {
        observed_at: '2026-12-08T12:00:00Z',
        tac,
        valid_from: validTo ? '2026-12-08T12:00:00Z' : undefined,
        valid_to: validTo,
      },
    ],
  };
}

const SIGMET =
  'TTZP SIGMET 3 VALID 081200/081600 TTPP- TTZP PIARCO FIR EMBD TS FCST WI N1200 W06200 TOP FL400 MOV E 15KT INTSF=';
const AIRMET =
  'TTZP AIRMET 1 VALID 081200/081500 TTPP- TTZP PIARCO FIR MOD TURB FL050/FL100 STNR WKN=';
const VAA =
  'VA ADVISORY\nDTG: 20261208/1200Z\nVAAC: WASHINGTON\nVOLCANO: SOUFRIERE-HILLS 360050\nADVISORY NR: 2026/12\nOBS VA CLD: SFC/FL100 MOV SE 20KT NC';
const TCA =
  'TC ADVISORY DTG: 20261208/1200Z TCAC: MIAMI TC: FIONA ADVISORY NR: 2026/5 MOV: NW 10KT';
const VONA =
  'VOLCANO OBSERVATORY NOTICE FOR AVIATION\nVOLCANO: KICK-EM-JENNY\nNOTICE NUMBER: 2026/3\nCURRENT AVIATION COLOUR CODE: RED';

describe('time copy', () => {
  it('formats the clock and the time left', () => {
    expect(validToClock(Date.parse('2026-12-08T16:05:00Z'))).toBe('16:05Z');
    expect(hoursLeftText(NOW - 1, NOW)).toBe('ends now');
    expect(hoursLeftText(NOW + 40 * 60_000, NOW)).toBe('40 min left');
    expect(hoursLeftText(NOW + 120 * 60_000, NOW)).toBe('2 h left');
    expect(hoursLeftText(NOW + 130 * 60_000, NOW)).toBe('2 h 10 min left');
  });
});

describe('warningTitle', () => {
  it('names the FIR, centre and sequence', () => {
    expect(warningTitle(SIGMET, 'sigmet')).toBe('Piarco FIR (TTZP) · SIGMET 3');
    expect(
      warningTitle(
        'KZNY SIGMET ALFA 2 VALID 081200/081600 KZNY- KZNY NEW YORK OCEANIC FIR SEV TURB',
        'sigmet',
      ),
    ).toBe('New York Oceanic FIR (KZNY) · SIGMET ALFA 2');
    expect(warningTitle(VAA, 'vaa')).toBe(
      `Washington \u00b7 ${productLabel('vaa')} 2026/12`,
    );
    expect(warningTitle(TCA, 'tca')).toBe(`Miami \u00b7 ${productLabel('tca')} 2026/5`);
    expect(warningTitle(VONA, 'vona')).toBe(`${productLabel('vona')} 2026/3`);
    expect(warningTitle('SIGMET', 'sigmet')).toBe('SIGMET');
  });
});

describe('warningSummary', () => {
  it('reads phenomenon, levels, movement and change', () => {
    expect(warningSummary(SIGMET)).toBe(
      'Thunderstorms, tops FL400, moving E at 15 kt, intensifying',
    );
    expect(warningSummary(AIRMET)).toBe(
      'Moderate turbulence, FL050 to FL100, stationary, weakening',
    );
    expect(warningSummary(VAA)).toBe(
      'Volcanic ash Soufriere-hills, SFC to FL100, moving SE at 20 kt, no change',
    );
    expect(warningSummary(TCA)).toBe('Tropical cyclone Fiona, moving NW at 10 kt');
    expect(warningSummary(VONA)).toBe('Volcano Kick-em-jenny');
    expect(warningSummary('TTZP SIGMET 9 VALID 081200/081600 TTPP-\nsecond line')).toBe(
      'TTZP SIGMET 9 VALID 081200/081600 TTPP-',
    );
    expect(warningSummary('MOV W 30 KMH')).toBe('Moving W at 30 kmh');
  });
});

describe('cards', () => {
  it('builds cards for active warnings only and sorts by severity then end time', () => {
    const inactive = area(
      'sigmet',
      'TTZP SIGMET 4 VALID 081700/082100 TTPP- TTZP PIARCO FIR EMBD TS',
      'TTZP-4',
    );
    const metar: LivePlace = {
      place_key: 'TTPP',
      product: 'metar',
      latitude: 10,
      longitude: -61,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-12-08T12:00:00Z',
          tac: 'METAR TTPP 081200Z 00000KT CAVOK',
        },
      ],
    };
    const cards = activeWarningCards(
      [
        area('airmet', AIRMET, 'TTZP-A1'),
        area('vaa', VAA, 'VAAC', '2026-12-08T18:00:00Z'),
        area('sigmet', SIGMET, 'TTZP-3'),
        area(
          'sigmet',
          'KZNY SIGMET BRAVO 1 VALID 081200/081400 KZNY- KZNY NEW YORK OCEANIC FIR SEV ICE',
          'KZNY-B1',
        ),
        area('tca', TCA, 'TCAC', '2026-12-08T18:00:00Z'),
        inactive,
        metar,
      ],
      NOW,
    );
    expect(cards.map((card) => card.placeKey)).toEqual([
      'KZNY-B1',
      'TTZP-3',
      'VAAC',
      'TCAC',
      'TTZP-A1',
    ]);
    expect(cards[1]?.validTo).toBe('16:00Z · 3 h left');
    expect(cards[1]?.productLabel).toBe('SIGMET');
    expect(warningCardFor(metar, NOW)).toBeNull();
    expect(warningCardFor(inactive, NOW)).toBeNull();
  });

  it('sorts same-severity cards by title when they end together', () => {
    const cards = activeWarningCards(
      [
        area(
          'sigmet',
          'TTZP SIGMET 2 VALID 081200/081600 TTPP- TTZP PIARCO FIR EMBD TS',
          'B',
        ),
        area(
          'sigmet',
          'TTZP SIGMET 1 VALID 081200/081600 TTPP- TTZP PIARCO FIR EMBD TS',
          'A',
        ),
      ],
      NOW,
    );
    expect(cards.map((card) => card.placeKey)).toEqual(['A', 'B']);
  });

  it('adds silent station cards with the overlay on', () => {
    const entries = new Map([
      [
        'MKJP',
        {
          icao: 'MKJP',
          grade: 'F',
          metarAvailabilityNumerator: 0,
          metarAvailabilityDenominator: 6,
        },
      ],
      [
        'TTPP',
        {
          icao: 'TTPP',
          grade: 'A',
          metarAvailabilityNumerator: 6,
          metarAvailabilityDenominator: 6,
        },
      ],
    ]);
    expect(silentStationCards(['TTPP', 'mkjp', 'MKJP'], undefined)).toEqual([]);
    const cards = silentStationCards(['TTPP', 'mkjp', 'MKJP'], entries);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.productLabel).toBe(LIVE_MAP_WARNING_SILENT);
    expect(cards[0]?.title).toBe('MKJP');
  });

  it('writes the header count', () => {
    expect(warningsCountText(1, 0)).toBe('1 active warning');
    expect(warningsCountText(3, 1)).toBe('3 active warnings · 1 silent station');
    expect(warningsCountText(0, 2)).toBe('0 active warnings · 2 silent stations');
  });
});
