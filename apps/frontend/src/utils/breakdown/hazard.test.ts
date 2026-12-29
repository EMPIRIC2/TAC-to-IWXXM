/**
 * SIGMET and AIRMET groups in parts, against recorded files.
 * [Corpus: fr FR-108] [Corpus: tests TC-UFB-030]
 */
import { describe, expect, it } from 'vitest';

import {
  recordedReport,
  recordedRows as rows,
  recordedWords as words,
  wordsFor,
  type RecordedName,
  rowsOf,
} from '@/test/breakdownSamples';
import { breakdown } from './breakdown';

describe('SIGMET and AIRMET groups', () => {
  it.each<[RecordedName, string, string, string[]]>([
    [
      'sigmet_heading',
      'SEV TURB',
      'Severe turbulence',
      [
        'SEV | Severe | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SigWxPhenomena/SEV_TURB"/>',
        'TURB | Turbulence | same',
      ],
    ],
    [
      'sigmet_heading',
      'FCST',
      'Forecast',
      ['FCST | Forecast, not observed | timeIndicator="FORECAST"'],
    ],
    [
      'sigmet_heading',
      'FL250/370',
      'From flight level 250 to 370',
      [
        'FL250 | Bottom | <aixm:lowerLimit uom="FL">250</aixm:lowerLimit>',
        '370 | Top | <aixm:upperLimit uom="FL">370</aixm:upperLimit>',
      ],
    ],
    [
      'sigmet_heading',
      'STNR',
      'Not moving',
      ['STNR | Stationary | <iwxxm:speedOfMotion uom="[kn_i]">0</iwxxm:speedOfMotion>'],
    ],
    [
      'sigmet_heading',
      'INTSF',
      'Getting stronger',
      ['INTSF | Intensifying | intensityChange="INTENSIFY"'],
    ],
    [
      'sigmet_fcst',
      'SEV ICE (FZRA)',
      'Severe icing from freezing rain',
      [
        'SEV | Severe | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SigWxPhenomena/SEV_ICE_FZRA"/>',
        'ICE | Icing | same',
        '(FZRA) | From freezing rain | same',
      ],
    ],
    [
      'sigmet_fcst',
      'SFC/FL100',
      'From the surface to flight level 100',
      [
        'SFC | From the surface | <aixm:lowerLimit>GND</aixm:lowerLimit>',
        'FL100 | Up to flight level 100 | <aixm:upperLimit uom="FL">100</aixm:upperLimit>',
      ],
    ],
    [
      'sigmet_fcst',
      'MOV NE 20KMH',
      'Moving north-east at 20 km/h',
      [
        'NE | Towards the north-east, 45° | not written',
        '20KMH | 20 km/h | not written',
      ],
    ],
    [
      'sigmet_fcst',
      'FCST AT 1600Z',
      'Forecast for 16:00 UTC',
      [
        'FCST | Forecast position | <iwxxm:forecastPositionAnalysis>',
        '1600Z | 16:00 UTC | 2026-12-24T16:00:00Z',
      ],
    ],
    [
      'sigmet_cnl',
      'CNL SIGMET 3 241200/241600',
      'Cancels SIGMET 3',
      [
        '3 | Number of the cancelled report | <iwxxm:cancelledReportSequenceNumber>3</iwxxm:cancelledReportSequenceNumber>',
        '241200 | It was valid from the 24th, 12:00 | <gml:beginPosition>2026-12-24T12:00:00Z</gml:beginPosition>',
        '241600 | It was valid to the 24th, 16:00 | <gml:endPosition>2026-12-24T16:00:00Z</gml:endPosition>',
      ],
    ],
    [
      'sigmet_tc',
      'TC GLORIA PSN N1200 W06000 CB',
      'Tropical cyclone Gloria with cumulonimbus',
      [
        'TC | Tropical cyclone | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SigWxPhenomena/TC"/>',
        'GLORIA | Name | <metce:name>Gloria</metce:name>',
        'N1200 W06000 | 12°00′N 60°00′W | 12.00 -60.00',
        'CB | Cumulonimbus | not written',
      ],
    ],
    [
      'sigmet_va',
      'VA ERUPTION MT SOUFRIERE PSN N1320 W06111 VA CLD',
      'Volcanic ash cloud from Mt Soufriere',
      [
        'VA CLD | Volcanic ash cloud | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SigWxPhenomena/VA"/>',
        'MT SOUFRIERE | Volcano | <metce:name>MT SOUFRIERE</metce:name>',
        'N1320 W06111 | 13°20′N 61°11′W | 13.3333 -61.1833',
      ],
    ],
    [
      'airmet_wind',
      'SFC WIND 040/40KT',
      'Surface wind from 40° at 40 kt',
      [
        'SFC WIND | Strong surface wind | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/AirWxPhenomena/SFC_WIND"/>',
        '040 | From 40° | <iwxxm:surfaceWindDirection uom="deg">40</iwxxm:surfaceWindDirection>',
        '40KT | 40 kt | <iwxxm:surfaceWindSpeed uom="[kn_i]">40</iwxxm:surfaceWindSpeed>',
      ],
    ],
    [
      'airmet_vis',
      'SFC VIS 1500M (BR)',
      'Surface visibility 1,500 m in mist',
      [
        'SFC VIS | Low surface visibility | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/AirWxPhenomena/SFC_VIS"/>',
        '1500M | 1,500 metres | <iwxxm:surfaceVisibility uom="m">1500</iwxxm:surfaceVisibility>',
        '(BR) | Mist | <iwxxm:surfaceVisibilityCause xlink:href="http://codes.wmo.int/49-2/WeatherCausingVisibilityReduction/BR"/>',
      ],
    ],
    [
      'airmet_cloud',
      'BKN CLD 400/3000FT',
      'Broken cloud from 400 ft to 3,000 ft',
      [
        'BKN CLD | Broken cloud | <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/AirWxPhenomena/BKN_CLD"/>',
        '400 | Base 400 ft | <iwxxm:cloudBase uom="[ft_i]">400</iwxxm:cloudBase>',
        '3000FT | Top 3,000 ft | <iwxxm:cloudTop uom="[ft_i]">3000</iwxxm:cloudTop>',
      ],
    ],
  ])('%s %s', (name, tac, text, expected) => {
    expect(words(name, tac)).toBe(text);
    expect(rows(name, tac)).toEqual(expected);
  });

  it('says an area with no shape in the file is not written', () => {
    expect(words('sigmet_heading', 'N OF N2635')).toBe('North of 26°35′N');
    expect(rows('sigmet_heading', 'N OF N2635')).toEqual([
      'N OF | North of | not written',
      'N2635 | 26°35′N | not written',
    ]);
  });

  it('reads the forecast area from the forecast block', () => {
    const report = recordedReport('sigmet_fcst');
    const areas = breakdown(report).groups.filter((group) =>
      group.tac.startsWith('WI '),
    );
    expect(areas).toHaveLength(2);
    const starts = areas.map((area) => area.parts[1]!.xmlStart!);
    const forecast = String(report.xml).indexOf('<iwxxm:forecastPositionAnalysis>');
    expect(starts[0]).toBeLessThan(forecast);
    expect(starts[1]).toBeGreaterThan(forecast);
  });

  it('reads a circle around a cyclone', () => {
    expect(words('sigmet_tc', 'WI 250NM OF TC CENTRE')).toBe(
      'Within 250 NM of the cyclone centre',
    );
    expect(rows('sigmet_tc', 'WI 250NM OF TC CENTRE')).toEqual([
      'WI 250NM | Circle, 250 NM radius | <gml:radius uom="[nmi_i]">250</gml:radius>',
      'OF TC CENTRE | Centred on the cyclone | 12.00 -60.00',
    ]);
  });
});

describe('SIGMET and AIRMET words for less common groups', () => {
  const START = 'TTZP SIGMET 1 VALID 242200/250200 TTPP- TTZP PIARCO FIR';
  it.each([
    ['SEV ICE', 'Severe icing'],
    ['RDOACT CLD', 'Radioactive cloud'],
    ['MT OBSC', 'Mountains hidden'],
    ['SFC VIS 0800M', 'Surface visibility 800 m'],
    ['SFC VIS 0800M FG', 'Surface visibility 800 m in fog'],
    ['SFC VIS 0800M (XX)', 'Surface visibility 800 m in xx'],
    ['OVC CLD SFC/ABV10000FT', 'Overcast cloud from the surface to above 10,000 ft'],
    ['TC NN PSN N12 W060', 'Tropical cyclone Nn'],
    ['OBS', 'Observed'],
    ['MOV N', 'Moving north'],
    ['NO VA EXP', 'No ash expected'],
    ['TC CENTRE PSN N1230 W06100', 'Cyclone centre at 12°30′N 61°00′W'],
    ['ENTIRE FIR', 'The whole region'],
    ['ABV FL250', 'Above flight level 250'],
    ['BLW FL250', 'Below flight level 250'],
    ['FL250', 'At flight level 250'],
    ['FL250/FL300', 'From flight level 250 to 300'],
    ['SFC/3000FT', 'From the surface to 3,000 ft'],
    ['2000/3000M', 'From 2,000 m to 3,000 m'],
    ['TOP 9000FT', 'Cloud tops at 9,000 ft'],
    ['TOP 9000', 'Cloud tops at 9,000'],
    ['TOP ABV FL450', 'Cloud tops above flight level 450'],
    [
      'WI 50KM OF LINE N1200 W06000 - N1400 W05800',
      'Within 50 km of a line, and more limits',
    ],
    ['WI 30NM OF N1200 W06000', 'Within 30 NM of 12°00′N 60°00′W'],
    ['N OF N1200 AND W OF W06000', 'North of, and more limits'],
    ['NE OF LINE N1200 W06000 - N1400 W05800', 'North-east of a line, and more limits'],
    [
      `WI ${'N1200 W06000 - N1300 W06100 - N1400 W06200 - '.repeat(4)}N1500 W06300`,
      'Inside a 13-sided area',
    ],
  ])('%s', (group, text) => {
    const shown = wordsFor('SIGMET', `${START} ${group}=`);
    expect(shown[4]).toBe(`${group} => ${text}`);
  });

  it('names both days of a period over midnight', () => {
    expect(wordsFor('SIGMET', `${START}=`)[1]).toBe(
      'VALID 242200/250200 => Valid from the 24th, 22:00 to the 25th, 02:00 UTC',
    );
  });

  it('finds the corners of a line and the one limit of a level in the file', () => {
    const report = recordedReport('sigmet', {
      tac: 'NE OF LINE N1200 W06000 - N1400 W05800 FL450',
    });
    const result = breakdown(report);
    expect(rowsOf(report, result, 'NE OF LINE N1200 W06000 - N1400 W05800')).toEqual([
      'NE OF LINE | North-east of a line | <gml:PolygonPatch>',
      'N1200 W06000 | 12°00′N 60°00′W | 12.0000 -60.0000',
      'N1400 W05800 | 14°00′N 58°00′W | 14.0000 -58.0000',
    ]);
    expect(rowsOf(report, result, 'FL450')).toEqual([
      'FL450 | At flight level 450 | <aixm:upperLimit uom="FL">450</aixm:upperLimit>',
    ]);
  });
});
