/**
 * Parts of an IWXXM file that are not in the TAC: the file header, the report
 * status and the tags that hold other values.
 * [Corpus: fr FR-108]
 */
import type { BreakdownGroup, BreakdownPart } from './types';
import { XmlRegion, part, tagStart } from './xmlRegion';

const ROOT_NAMES: Record<string, [string, string]> = {
  VAA: ['VolcanicAshAdvisory', 'volcanic ash advisory'],
  TCA: ['TropicalCycloneAdvisory', 'tropical cyclone advisory'],
  SWXA: ['SpaceWeatherAdvisory', 'space weather advisory'],
  VONA: ['VolcanoObservatoryNoticeForAviation', 'volcano notice for aviation'],
};

const PREFIXES: [string, string][] = [
  ['iwxxm', 'Weather report tags from ICAO and WMO'],
  ['xlink', 'Links, such as to code lists'],
  ['gml', 'Times, positions and shapes'],
  ['aixm', 'Airports, airspace and units'],
  ['metce', 'WMO names, such as volcanoes'],
  ['xsi', 'XML helper tags'],
];

/** Parts that the file holds; the others are left out. */
const written = (parts: BreakdownPart[]) =>
  parts.filter((item) => item.xmlStart !== null);

/** One group of extras. */
function extra(
  tac: string,
  words: string,
  note: string,
  parts: BreakdownPart[],
): BreakdownGroup {
  return { tac, label: '', value: tac, words, note, level: 0, parts: written(parts) };
}

/** Whether a file uses a prefix after it declares it. */
const isUsed = (xml: string, prefix: string) =>
  new RegExp(`[\\s</]${prefix}:`).test(xml.replace(/xmlns:\w+=/g, ''));

/** XML line, prefixes and report id. */
function headerParts(file: XmlRegion, product: string): BreakdownPart[] {
  const root = ROOT_NAMES[product];
  return [
    part('XML', 'An XML file, saved as UTF-8 text', file.take(/<\?xml [^>]*\?>/)),
    ...(root
      ? [
          part(
            root[0],
            `Report type: ${root[1]}`,
            file.take(tagStart(`iwxxm:${root[0]}`)),
          ),
        ]
      : []),
    ...PREFIXES.map(([prefix, meaning]) =>
      part(
        `${prefix}:`,
        isUsed(file.xml, prefix) ? meaning : `${meaning}, unused here`,
        file.take(new RegExp(`xmlns:${prefix}="[^"]*"`)),
      ),
    ),
    part('gml:id', 'Report id. Same TAC, same id', file.take(/gml:id="[^"]*"/)),
  ];
}

const STATUSES: Record<string, [string, string]> = {
  NORMAL: ['Normal', 'Not a correction or amendment'],
  CORRECTION: ['Correction', 'Corrects an earlier report'],
  AMENDMENT: ['Amendment', 'Replaces an earlier report'],
};

const STATUS_NOTES: Record<string, string> = {
  METAR: 'COR or AUTO in the TAC changes these.',
  SPECI: 'COR or AUTO in the TAC changes these.',
  TAF: 'COR or AMD in the TAC changes these.',
};

/** Value of an attribute on the report. */
const attributeOf = (xml: string, name: string) =>
  new RegExp(`${name}="([^"]*)"`).exec(xml)?.[1] ?? '';

/** Status, use and station of the report. */
function statusGroup(file: XmlRegion, product: string): BreakdownGroup {
  const status = attributeOf(file.xml, 'reportStatus');
  const [name, meaning] = STATUSES[status] ?? [status, status];
  const real = attributeOf(file.xml, 'permissibleUsage') === 'OPERATIONAL';
  const auto = attributeOf(file.xml, 'automatedStation') === 'true';
  return extra(
    'Report status',
    `${name}, ${real ? 'for real use' : 'a test or an exercise'}`,
    STATUS_NOTES[product] ?? '',
    [
      part('reportStatus', meaning, file.take(/reportStatus="[^"]*"/)),
      part(
        'permissibleUsage',
        real ? 'For real use, not an exercise' : 'Not for real use',
        file.take(/permissibleUsage="[^"]*"/),
      ),
      part(
        'automatedStation',
        auto ? 'Marked AUTO' : 'Not marked AUTO',
        file.take(/automatedStation="[^"]*"/),
      ),
    ],
  );
}

type Tag = [name: string, meaning: string];

const CLOUD_TAGS = (cloud: Tag): Tag[] => [
  ['cloud', 'All the cloud layers'],
  cloud,
  ['layer', 'One cloud layer'],
];

const OBSERVATION_TAGS: Tag[] = [
  ['observation', 'Everything observed'],
  ['MeteorologicalAerodromeObservation', 'Airport observation, not CAVOK'],
  ...CLOUD_TAGS(['AerodromeCloud', 'Cloud at the airport']),
  ['trendForecast', 'One trend group'],
];

const HAZARD_TAGS: Tag[] = [
  ['analysisCollection', 'Everything known about the hazard'],
  ['analysisAndForecastPositionAnalysis', 'The hazard now, and later if given'],
  ['analysis', 'The hazard as observed or forecast'],
  ['member', 'One hazard area'],
  ['geometry', 'Its shape and height'],
];

const GROUPING_TAGS: Record<string, Tag[]> = {
  METAR: OBSERVATION_TAGS,
  SPECI: OBSERVATION_TAGS,
  TAF: [
    ['baseForecast', 'The main forecast'],
    ['MeteorologicalAerodromeForecast', 'Airport forecast, not CAVOK'],
    ['phenomenonTime', 'Link: same period as the whole TAF'],
    ...CLOUD_TAGS(['AerodromeCloudForecast', 'Forecast cloud at the airport']),
    ['changeForecast', 'One change group'],
  ],
  SIGMET: HAZARD_TAGS,
  AIRMET: HAZARD_TAGS,
  VAA: [
    ['observation', 'The observed ash'],
    ['VolcanicAshObservedOrEstimatedConditions', 'Ash details are given'],
  ],
  TCA: [
    ['observation', 'The observed cyclone'],
    ['TropicalCycloneObservedConditions', 'Position, movement and strength'],
    ['forecast', 'One forecast time'],
    ['TropicalCycloneForecastConditions', 'Forecast position and strength'],
  ],
  SWXA: [
    ['analysis', 'One observed or forecast time'],
    ['intensityAndRegion', 'How strong it is, and where'],
    ['region', 'One part of the Earth'],
    ['location', 'Its shape'],
  ],
  VONA: [
    ['feature', 'The volcano or the ash cloud'],
    ['phenomenonGeometry', 'Where it is'],
    ['phenomenonProperty', 'More about it'],
  ],
};

/** Tags with no value of their own. */
function groupingParts(file: XmlRegion, product: string): BreakdownPart[] {
  const tags = GROUPING_TAGS[product] ?? [];
  const parts = tags.map(([name, meaning]) => {
    const slice = file.take(new RegExp(`<iwxxm:${name}(?: (?![^>]*nilReason)[^>]*)?>`));
    const isOk = slice && file.xml.slice(slice.start, slice.end).includes('OK="true"');
    return part(name, isOk ? meaning.replace('not ', '') : meaning, slice);
  });
  return HAZARD_TAGS === tags
    ? [
        ...parts,
        part(
          'AirspaceVolume',
          'A block of airspace',
          file.take(/<aixm:AirspaceVolume [^>]*>/),
        ),
      ]
    : parts;
}

/**
 * Parts of the file that are not in the TAC.
 * @param xml - IWXXM file
 * @param product - Report type
 * @example
 * // extraGroups(xml, 'METAR').map((group) => group.tac);
 */
export function extraGroups(xml: string, product: string): BreakdownGroup[] {
  const file = new XmlRegion(xml);
  return [
    extra(
      'File header',
      'How every IWXXM file starts',
      'xmlns gives each set of tags a short prefix. The addresses are names, not pages to open.',
      headerParts(file, product),
    ),
    statusGroup(file, product),
    extra(
      'Grouping tags',
      'Hold related values together',
      'They add no weather values of their own.',
      groupingParts(file, product),
    ),
  ];
}
