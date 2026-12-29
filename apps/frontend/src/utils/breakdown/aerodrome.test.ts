/**
 * METAR, SPECI and TAF groups in parts, against recorded files.
 * [Corpus: fr FR-108] [Corpus: tests TC-UFB-030]
 */
import { describe, expect, it } from 'vitest';

import {
  recordedReport,
  rowsOf,
  recordedRows as rows,
  recordedWords as words,
  wordsFor,
  type RecordedName,
} from '@/test/breakdownSamples';
import { breakdown } from './breakdown';

describe('METAR and SPECI groups', () => {
  it.each<[RecordedName, string, string, string[]]>([
    [
      'metar_full',
      'COR',
      'Correction',
      ['COR | Corrects an earlier report | reportStatus="CORRECTION"'],
    ],
    [
      'metar_full',
      'AUTO',
      'Automated report',
      ['AUTO | Made by an automatic station | automatedStation="true"'],
    ],
    [
      'metar_full',
      '060V120',
      'Wind direction varies from 60° to 120°',
      [
        '060 | Lowest direction 60° | <iwxxm:extremeCounterClockwiseWindDirection uom="deg">60</iwxxm:extremeCounterClockwiseWindDirection>',
        '120 | Highest direction 120° | <iwxxm:extremeClockwiseWindDirection uom="deg">120</iwxxm:extremeClockwiseWindDirection>',
      ],
    ],
    [
      'metar_full',
      '1500SW',
      'Lowest visibility 1,500 m to the south-west',
      [
        '1500 | 1,500 metres | <iwxxm:minimumVisibility uom="m">1500</iwxxm:minimumVisibility>',
        'SW | Towards the south-west, 225° | <iwxxm:minimumVisibilityDirection uom="deg">225</iwxxm:minimumVisibilityDirection>',
      ],
    ],
    [
      'metar_full',
      'R10/0800U',
      'Runway 10 visual range 800 m, improving',
      [
        'R10 | Runway 10 | <aixm:designator>10</aixm:designator>',
        '0800 | 800 metres | <iwxxm:meanRVR uom="m">800</iwxxm:meanRVR>',
        'U | Improving | pastTendency="UPWARD"',
      ],
    ],
    [
      'metar_full',
      'R28L/P2000',
      'Runway 28L visual range more than 2,000 m',
      [
        'R28L | Runway 28L | <aixm:designator>28L</aixm:designator>',
        'P2000 | More than 2,000 metres | <iwxxm:meanRVR uom="m">2000</iwxxm:meanRVR>',
      ],
    ],
    [
      'metar_full',
      '+TSRA',
      'Heavy thunderstorm with rain',
      [
        '+ | Heavy | <iwxxm:presentWeather xlink:href="http://codes.wmo.int/306/4678/+TSRA"/>',
        'TS | Thunderstorm | same',
        'RA | Rain | same',
      ],
    ],
    [
      'metar_full',
      'M02/M05',
      'Air −2 °C, dew point −5 °C',
      [
        'M02 | Air −2 °C | <iwxxm:airTemperature uom="Cel">-2.0</iwxxm:airTemperature>',
        'M05 | Dew point −5 °C | <iwxxm:dewpointTemperature uom="Cel">-5.0</iwxxm:dewpointTemperature>',
      ],
    ],
    [
      'metar_full',
      'RESHRA',
      'Recent rain showers',
      [
        'RE | In the past hour, not now | <iwxxm:recentWeather xlink:href="http://codes.wmo.int/306/4678/SHRA"/>',
        'SH | Showers | same',
        'RA | Rain | same',
      ],
    ],
    [
      'metar_full',
      'WS R10',
      'Wind shear on runway 10',
      [
        'WS | Wind shear | <iwxxm:windShear>',
        'R10 | Runway 10 | <aixm:designator>10</aixm:designator>',
      ],
    ],
    [
      'metar_full',
      'W19/S4',
      'Sea 19 °C, sea state 4',
      [
        'W19 | Sea surface 19 °C | <iwxxm:seaSurfaceTemperature uom="Cel">19.0</iwxxm:seaSurfaceTemperature>',
        'S4 | Sea state 4 | <iwxxm:seaState xlink:href="http://codes.wmo.int/bufr4/codeflag/0-22-061/4"/>',
      ],
    ],
    [
      'metar_full',
      'FM1230',
      'From 12:30 UTC',
      [
        'FM1230 | From 12:30 | <gml:beginPosition>2026-12-24T12:30:00Z</gml:beginPosition>',
      ],
    ],
    [
      'metar_full',
      'TL1300',
      'Until 13:00 UTC',
      [
        'TL1300 | Until 13:00 | <gml:endPosition>2026-12-24T13:00:00Z</gml:endPosition>',
      ],
    ],
    [
      'metar_full',
      'AT1400',
      'At 14:00 UTC',
      ['AT1400 | At 14:00 | <gml:timePosition>2026-12-24T14:00:00Z</gml:timePosition>'],
    ],
    [
      'metar_full',
      'NSW',
      'No significant weather',
      [
        'NSW | The weather ends | <iwxxm:weather nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>',
      ],
    ],
    [
      'metar_full',
      'RMK CB E MOV W',
      'Remarks',
      ['RMK CB E MOV W | Kept as a comment in the file | <!-- RMK CB E MOV W -->'],
    ],
    [
      'metar_cavok',
      'CAVOK',
      'Cloud and visibility OK',
      ['CAVOK | 10 km or more, no low cloud, no weather | cloudAndVisibilityOK="true"'],
    ],
    [
      'metar_cavok',
      '00000KT',
      'Calm wind',
      [
        '000 | No direction | <iwxxm:meanWindDirection uom="deg">0</iwxxm:meanWindDirection>',
        '00 | Calm | <iwxxm:meanWindSpeed uom="[kn_i]">0</iwxxm:meanWindSpeed>',
        'KT | Unit: knots | uom="[kn_i]"',
      ],
    ],
    [
      'metar_cavok',
      'A2992',
      'QNH 29.92 inHg',
      [
        'A | Pressure at sea level (QNH), inches of mercury | <iwxxm:qnh uom="hPa">',
        '2992 | 29.92 | <iwxxm:qnh uom="hPa">1013.2</iwxxm:qnh>',
      ],
    ],
    [
      'metar_cavok',
      'WS ALL RWY',
      'Wind shear on all runways',
      [
        'WS | Wind shear | <iwxxm:windShear>',
        'ALL RWY | All runways | allRunways="true"',
      ],
    ],
    [
      'metar_missing',
      '/////KT',
      'Wind not measured',
      [
        '/////KT | No value | <iwxxm:surfaceWind xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/notObservable"/>',
      ],
    ],
    [
      'metar_missing',
      'NCD',
      'No cloud detected',
      [
        'NCD | The automatic station saw no cloud | <iwxxm:cloud xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/notDetectedByAutoSystem"/>',
      ],
    ],
    [
      'metar_us',
      'VCSH',
      'Showers near the airport',
      [
        'VC | Near the airport | <iwxxm:presentWeather xlink:href="http://codes.wmo.int/306/4678/VCSH"/>',
        'SH | Showers | same',
      ],
    ],
    [
      'metar_us',
      'VV003',
      'Vertical visibility 300 ft',
      [
        'VV | Sky hidden | <iwxxm:verticalVisibility uom="[ft_i]">',
        '003 | 300 ft | <iwxxm:verticalVisibility uom="[ft_i]">300</iwxxm:verticalVisibility>',
      ],
    ],
    [
      'metar_us',
      'VRB02KT',
      'Wind from varying directions at 2 kt',
      [
        'VRB | Direction varies | variableWindDirection="true"',
        '02 | Mean speed 2 kt | <iwxxm:meanWindSpeed uom="[kn_i]">2</iwxxm:meanWindSpeed>',
        'KT | Unit: knots | uom="[kn_i]"',
      ],
    ],
    [
      'metar_nil',
      'NIL',
      'Report missing',
      [
        'NIL | No report was made | <iwxxm:observation nilReason="http://codes.wmo.int/common/nil/missing"/>',
      ],
    ],
  ])('%s %s', (name, tac, text, expected) => {
    expect(words(name, tac)).toBe(text);
    expect(rows(name, tac)).toEqual(expected);
  });

  it('reads a visibility in statute miles', () => {
    expect(words('metar_us', '1 1/2SM')).toBe('Visibility 1 1/2 statute miles');
    expect(rows('metar_us', '1 1/2SM')).toEqual([
      '1 1/2SM | 1 1/2 statute miles | <iwxxm:prevailingVisibility uom="m">2414</iwxxm:prevailingVisibility>',
    ]);
  });

  it('uses the words of the decoder for a group with no rule of its own', () => {
    const report = recordedReport('metar_nil', {
      tac: 'METAR TTPP 241200Z R10/190055 XYZZY 12345 NIL=',
      groups: [
        {
          id: 1,
          start: 19,
          end: 29,
          tac: 'R10/190055',
          words: 'Runway state',
          element: 'observation',
          fragment: null,
        },
        {
          id: 2,
          start: 30,
          end: 41,
          tac: 'XYZZY 12345',
          words: 'Not decoded',
          element: null,
          fragment: null,
        },
      ],
    });
    const result = breakdown(report);
    expect(rowsOf(report, result, 'R10/190055')).toEqual([
      'R10/190055 | Runway state | <iwxxm:observation nilReason="http://codes.wmo.int/common/nil/missing"/>',
    ]);
    expect(rowsOf(report, result, 'XYZZY 12345')).toEqual([
      'XYZZY 12345 | Not decoded | not written',
    ]);
  });

  it('starts a line for the bulletin heading', () => {
    expect(words('metar_us', 'SAUS70 KWBC 241200')).toBe('Bulletin heading');
    expect(rows('metar_us', 'SAUS70 KWBC 241200')).toEqual([
      'SAUS70 | Bulletin type and area | not written',
      'KWBC | Sending centre | not written',
      '241200 | Sent on the 24th, 12:00 UTC | not written',
    ]);
  });

  it('reads each trend group from its own block of the file', () => {
    const report = recordedReport('metar_full');
    const result = breakdown(report);
    expect(rowsOf(report, result, '2000')).toEqual([
      '2000 | 2,000 metres | <iwxxm:prevailingVisibility uom="m">2000</iwxxm:prevailingVisibility>',
    ]);
    expect(rowsOf(report, result, 'BECMG')).toEqual([
      'BECMG | Conditions change, then stay changed | changeIndicator="BECOMING"',
    ]);
    expect(rowsOf(report, result, 'BKN010TCU')[2]).toMatch(
      /^TCU \| Towering cumulus \| <iwxxm:cloudType .*\/TCU"\/>$/,
    );
  });
});

describe('TAF groups', () => {
  it.each<[RecordedName, string, string, string[]]>([
    [
      'taf_full',
      'AMD',
      'Amendment',
      ['AMD | Replaces the earlier forecast | reportStatus="AMENDMENT"'],
    ],
    [
      'taf_full',
      'TX32/2418Z',
      'Highest temperature 32 °C on the 24th, 18:00 UTC',
      [
        'TX32 | Highest 32 °C | <iwxxm:maximumAirTemperature uom="Cel">32</iwxxm:maximumAirTemperature>',
        '2418Z | On the 24th, 18:00 | <gml:timePosition>2026-12-24T18:00:00Z</gml:timePosition>',
      ],
    ],
    [
      'taf_full',
      'PROB30 TEMPO',
      '30% chance of a temporary change',
      [
        'PROB30 | 30% chance | changeIndicator="PROBABILITY_30_TEMPORARY_FLUCTUATIONS"',
        'TEMPO | For less than half the period | same',
      ],
    ],
    [
      'taf_full',
      'PROB40',
      '40% chance',
      ['PROB40 | 40% chance | changeIndicator="PROBABILITY_40"'],
    ],
    [
      'taf_full',
      '2418/2502',
      '24th, 18:00 to 25th, 02:00 UTC',
      [
        '2418 | From 18:00 | <gml:beginPosition>2026-12-24T18:00:00Z</gml:beginPosition>',
        '2502 | To the 25th, 02:00 | <gml:endPosition>2026-12-25T02:00:00Z</gml:endPosition>',
      ],
    ],
    [
      'taf_full',
      '09015G30MPS',
      'Wind from 90° at 15 m/s, gusts 30 m/s',
      [
        '090 | From 90° | <iwxxm:meanWindDirection uom="deg">90</iwxxm:meanWindDirection>',
        '15 | Mean speed 15 m/s | <iwxxm:meanWindSpeed uom="m/s">15</iwxxm:meanWindSpeed>',
        'G30 | Gusts 30 m/s | <iwxxm:windGustSpeed uom="m/s">30</iwxxm:windGustSpeed>',
        'MPS | Unit: metres per second | uom="m/s"',
      ],
    ],
    [
      'taf_full',
      'FZRA',
      'Moderate freezing rain',
      [
        'FZ | Freezing | <iwxxm:weather xlink:href="http://codes.wmo.int/306/4678/FZRA"/>',
        'RA | Rain | same',
      ],
    ],
    [
      'taf_full',
      'FM242000',
      'From the 24th, 20:00 UTC',
      [
        'FM | A full change from this time | changeIndicator="FROM"',
        '242000 | From the 24th, 20:00 | <gml:beginPosition>2026-12-24T20:00:00Z</gml:beginPosition>',
      ],
    ],
    [
      'taf_full',
      'NSC',
      'No significant cloud',
      [
        'NSC | No cloud that matters for operations | <iwxxm:cloud nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>',
      ],
    ],
    [
      'taf_nil',
      'NIL',
      'Report missing',
      [
        'NIL | No report was made | <iwxxm:baseForecast nilReason="http://codes.wmo.int/common/nil/missing"/>',
      ],
    ],
    [
      'taf_cnl',
      'CNL',
      'Cancelled',
      ['CNL | Cancels the forecast | isCancelReport="true"'],
    ],
  ])('%s %s', (name, tac, text, expected) => {
    expect(words(name, tac)).toBe(text);
    expect(rows(name, tac)).toEqual(expected);
  });

  it('puts the groups after a change indicator one level down', () => {
    const { groups } = breakdown(recordedReport('taf_full'));
    expect(
      groups.filter((group) => group.level === 0).map((group) => group.tac),
    ).toEqual([
      'TAF',
      'AMD',
      'TTPP',
      '241130Z',
      '2412/2512',
      'VRB03KT',
      'CAVOK',
      'TX32/2418Z',
      'TNM02/2510Z',
      'PROB30 TEMPO',
      'PROB40',
      'FM242000',
      '=',
    ]);
  });
});

describe('METAR and TAF words for less common groups', () => {
  it.each([
    ['27015P50KT', null],
    ['270P99KT', 'Wind from 270° at more than 99 kt'],
    ['R09/M0050N', 'Runway 09 visual range less than 50 m, no change'],
    ['R09/0350', 'Runway 09 visual range 350 m'],
    ['P6SM', 'Visibility more than 6 statute miles'],
    ['M1/4SM', 'Visibility less than 1/4 statute mile'],
    ['1SM', 'Visibility 1 statute mile'],
    ['+FC', 'Tornado or waterspout'],
    ['BLSN', 'Blowing snow'.replace('Blowing', 'Moderate blowing')],
    ['BCFG', 'Fog patches'],
    ['TS', 'Thunderstorm'],
    ['VC', null],
    ['OVC001', 'Overcast at 100 ft'],
  ])('%s', (group, text) => {
    const shown = wordsFor('METAR', `METAR TTPP 241200Z ${group}=`);
    expect(shown[3]).toBe(`${group} => ${text ?? 'Not decoded'}`);
  });

  it.each([
    ['01', '1st'],
    ['02', '2nd'],
    ['03', '3rd'],
    ['11', '11th'],
    ['12', '12th'],
    ['13', '13th'],
    ['22', '22nd'],
    ['30', '30th'],
  ])('day %s reads %s', (day, text) => {
    expect(wordsFor('METAR', `METAR TTPP ${day}1200Z NIL=`)[2]).toContain(
      `the ${text}, 12:00`,
    );
  });

  it('reads a second code like a bulletin heading as text', () => {
    expect(wordsFor('METAR', 'METAR TTPP SAUS70 KWBC 241200')[2]).toBe(
      'SAUS70 KWBC 241200 => Not decoded',
    );
  });
});
