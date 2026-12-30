/**
 * Advisory lines in parts, against recorded files.
 * [Corpus: fr FR-108] [Corpus: tests TC-UFB-030]
 */
import { describe, expect, it } from 'vitest';

import {
  excerptOf,
  recordedReport,
  recordedRows as rows,
  recordedWords as words,
  wordsFor,
  type RecordedName,
} from '@/test/breakdownSamples';
import { breakdown } from './breakdown';

describe('Advisories', () => {
  it('keeps the line label apart from its value', () => {
    const { groups, layout } = breakdown(recordedReport('vaa'));
    expect(layout).toBe('lines');
    expect(groups[0]).toMatchObject({ label: 'DTG', value: '20240923/0130Z' });
  });

  it.each<[RecordedName, string, string, string[]]>([
    [
      'swxa',
      'SWX EFFECT: HF COM',
      'Effect: HF radio communication',
      ['HF COM | HF radio communication | <iwxxm:effect>HF_COM</iwxxm:effect>'],
    ],
    [
      'swxa',
      'NR RPLC: 2020/1',
      'Replaces advisory 1 of 2020',
      [
        '2020/1 | Replaced advisory number | <iwxxm:replacedAdvisoryNumber>2020/1</iwxxm:replacedAdvisoryNumber>',
      ],
    ],
    [
      'swxa',
      'FCST SWX +6 HR: 08/0700Z SEV MNH',
      '8th 07:00 UTC: severe, middle latitudes north',
      [
        '08/0700Z | Forecast time | <gml:timePosition>2020-11-08T07:00:00Z</gml:timePosition>',
        'SEV | Severe | <iwxxm:intensity>SEV</iwxxm:intensity>',
        'MNH | Middle latitudes, northern hemisphere | <iwxxm:locationIndicator xlink:href="http://codes.wmo.int/49-2/SpaceWxLocation/MNH"/>',
      ],
    ],
    [
      'swxa',
      'FCST SWX +18 HR: 08/1900Z NO SWX EXP',
      '8th 19:00 UTC: no space weather expected',
      [
        '08/1900Z | Forecast time | <gml:timePosition>2020-11-08T19:00:00Z</gml:timePosition>',
        'NO SWX EXP | No space weather expected | <iwxxm:intensityAndRegion nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>',
      ],
    ],
    [
      'vona',
      'CURRENT COLOUR CODE: YELLOW',
      'Colour code now: yellow',
      [
        'YELLOW | Aviation colour code | <iwxxm:currentColourCode xlink:href="http://codes.wmo.int/iwxxm/AviationColourCode/YELLOW"/>',
      ],
    ],
    [
      'vona',
      'VOLCANO: KARYMSKY 300130',
      'Karymsky, volcano number 300130',
      [
        'KARYMSKY | Name | <iwxxm:name>KARYMSKY</iwxxm:name>',
        '300130 | Volcano number | <iwxxm:IAVCEINumber>300130</iwxxm:IAVCEINumber>',
      ],
    ],
    [
      'vona',
      'VA CLD HGT: 15KM AMSL',
      'Ash cloud top 15 km above mean sea level',
      [
        '15KM | 15 kilometres | <iwxxm:elevation uom="M">15000</iwxxm:elevation>',
        'AMSL | Above mean sea level | <iwxxm:verticalReference>MSL</iwxxm:verticalReference>',
      ],
    ],
    [
      'vona',
      'ONSET: NIL',
      'Start time: none given',
      ['NIL | Nothing to add | not written'],
    ],
    [
      'vona',
      'MOV: SW',
      'Ash moving south-west',
      ['SW | Towards the south-west, 225° | not written'],
    ],
  ])('%s %s', (name, tac, text, expected) => {
    expect(words(name, tac)).toBe(text);
    expect(rows(name, tac)).toEqual(expected);
  });

  it('joins the lines of a long value', () => {
    const report = recordedReport('vona');
    const contact = breakdown(report).groups.find((group) => group.label === 'CTC')!;
    expect(contact.value).toMatch(/VOLCANO\.COM, WWW\.VOLCANO\.COM$/);
    expect(excerptOf(report, contact.parts[0]!)).toMatch(/^<iwxxm:contacts>DUTY/);
  });
});

describe('Advisory words for less common values', () => {
  const decoded = (words: string) => ({
    groups: [
      { id: 1, start: 0, end: 200, tac: 'X', words, element: null, fragment: null },
    ],
  });

  it.each([
    ['VAA', 'VOLCANO: UNKNOWN', 'Unknown'],
    ['VAA', 'VOLCANO: KARYMSKY 1000-13', 'Karymsky, volcano number 1000-13'],
    ['VAA', 'SOURCE ELEV: 5000FT AMSL', '5,000 ft above mean sea level'],
    [
      'VAA',
      'ERUPTION DETAILS: ERUPTION AT 20240923/0000Z VA TO FL300',
      'Erupted 23 September 00:00 UTC',
    ],
    ['VAA', 'OBS VA CLD: FL250/300', 'Ash from FL250 to FL300'],
    [
      'VAA',
      'FCST VA CLD +6 HR: 23/0700Z FL250/350',
      '23rd 07:00 UTC: ash from FL250 to FL350',
    ],
    ['VAA', 'INFO SOURCE: GOES-16 AIREP', 'Source: GOES-16 AIREP'],
    ['VAA', 'RMK: ASH NOT SEEN', 'Remarks'],
    ['VAA', 'ADVISORY NR: 7', 'Advisory 7'],
    [
      'VAA',
      'NXT ADVISORY: NO FURTHER ADVISORIES',
      'Next advisory: NO FURTHER ADVISORIES',
    ],
    ['VONA', 'ONSET: 20240216/0100Z', 'Start time: 20240216/0100Z'],
    ['VONA', 'DUR: 2 HR', 'Duration: 2 HR'],
    ['TCA', 'TCAC: MIAMI', 'Miami Tropical Cyclone Advisory Centre'],
    ['TCA', 'CB: WI 250NM OF TC CENTRE', 'Cumulonimbus within 250 NM'],
    ['SWXA', 'SWX EFFECT: OTHER', 'Effect: OTHER'],
    [
      'SWXA',
      'OBS SWX: 08/0100Z MOD EQN W18000 - E18000',
      '8th 01:00 UTC: moderate, equator north',
    ],
  ])('%s %s', (product, line, text) => {
    expect(wordsFor(product, `${line}=`)).toEqual([`${line} => ${text}`]);
  });

  it.each([
    ['VAA', 'DTG: 23/0130Z'],
    ['VAA', 'PSN: UNKNOWN'],
    ['VAA', 'SOURCE ELEV: UNKNOWN'],
    ['VAA', 'ERUPTION DETAILS: UNKNOWN'],
    ['VAA', 'OBS VA DTG: UNKNOWN'],
    ['VAA', 'OBS VA CLD: NOT IDENTIFIABLE'],
    ['VAA', 'FCST VA CLD +6 HR: NOT AVBL'],
    ['VAA', 'FCST VA CLD +6 HR: 23/0700Z NOT PROVIDED'],
    ['VONA', 'VA CLD HGT: UNKNOWN'],
    ['VONA', 'MOV: UNKNOWN'],
    ['TCA', 'OBS PSN: UNKNOWN'],
    ['TCA', 'CB: NIL'],
    ['TCA', 'MOV: STNR'],
    ['TCA', 'INTST CHANGE: UNKNOWN'],
    ['TCA', 'C: UNKNOWN'],
    ['TCA', 'MAX WIND: UNKNOWN'],
    ['TCA', 'FCST MAX WIND +6 HR: UNKNOWN'],
    ['SWXA', 'OBS SWX: UNKNOWN'],
    ['SWXA', 'NEW LABEL: SOME TEXT'],
    ['SWXA', 'NEW LABEL:'],
  ])('%s %s keeps the words of the decoder', (product, line) => {
    expect(wordsFor(product, line, decoded('Words of the decoder'))[0]).toMatch(
      / => Words of the decoder$/,
    );
    expect(wordsFor(product, line)[0]).toMatch(/ => Not decoded$/);
  });

  it('reads the bulletin heading before the first line', () => {
    expect(wordsFor('VAA', 'FVFE01 RJTD 230130\nVA ADVISORY\nAREA: RUSSIA=')).toEqual([
      'FVFE01 RJTD 230130 => Bulletin heading',
      'AREA: RUSSIA => State or region: Russia',
    ]);
  });

  it('shows text with no labelled line as it is', () => {
    expect(wordsFor('VAA', 'VA ADVISORY SOME TEXT')).toEqual([
      'SOME TEXT => Not decoded',
    ]);
  });
});
