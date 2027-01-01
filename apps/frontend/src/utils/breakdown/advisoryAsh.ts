/**
 * Lines of volcanic ash advisories and volcano notices.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import {
  areaPart,
  ashLayer,
  forecastLayerParts,
  metresSlice,
  observedLayerParts,
  stampOf,
  stampSlice,
  stampWords,
} from './advisoryParts';
import type { LineRule } from './advisoryLine';
import { forecastBlock, textLine } from './advisoryLine';
import { NOTES } from './sharedRules';
import {
  COMPASS_CODE,
  SPEED_UNITS,
  capital,
  clock,
  compassDegrees,
  compassWords,
  dayMonth,
  grouped,
  nameCase,
  ordinal,
} from './terms';
import type { BreakdownPart } from './types';
import type { XmlRegion } from './xmlRegion';
import { anyLeaf, codeLink, leaf, leafNumber, part } from './xmlRegion';

const VOLCANO: LineRule = {
  label: /VOLCANO/,
  read: (value, { file }) => {
    const [, name, number] = /^(.*?)(?:\s+([\d-]+))?$/.exec(value) as RegExpExecArray;
    const words = number
      ? `${nameCase(String(name))}, volcano number ${number}`
      : nameCase(value);
    const whole = file.take(leaf('metce:name', value));
    if (whole || !number) {
      const meaning = number ? 'Name and number together' : 'Name';
      return { words, parts: [part(value, meaning, whole)] };
    }
    return {
      words,
      parts: [
        part(String(name), 'Name', file.take(leaf('iwxxm:name', String(name)))),
        part(number, 'Volcano number', file.take(leaf('iwxxm:IAVCEINumber', number))),
      ],
    };
  },
};

const SOURCE_ELEVATION: LineRule = {
  label: /SOURCE ELEV/,
  read: (value, { file }) => {
    const match = /^(\d+)(M|FT) AMSL$/.exec(value);
    if (!match) {
      return null;
    }
    const metres = Number(match[1]);
    const feet = match[2] === 'FT';
    return {
      words: `${grouped(metres)} ${feet ? 'ft' : 'm'} above mean sea level`,
      parts: [
        part(
          `${metres}${match[2]}`,
          `${grouped(metres)} ${feet ? 'feet' : 'metres'}`,
          metresSlice(file, '(?:iwxxm:sourceElevationAMSL|iwxxm:elevation)', metres),
        ),
        part(
          'AMSL',
          'Above mean sea level',
          file.take(/sourceElevationAMSL/) ??
            file
              .block('iwxxm:sourceElevation')
              .take(/<iwxxm:verticalReference>MSL<\/iwxxm:verticalReference>/),
        ),
      ],
    };
  },
};

const ERUPTION: LineRule = {
  label: /ERUPTION DETAILS/,
  read: (value, { file }) => {
    const match = /^ERUPTION AT (\S+Z)\s+(.+)$/.exec(value);
    const stamp = match && stampOf(String(match[1]));
    if (!match || !stamp?.date) {
      return null;
    }
    const rest = String(match[2]);
    const height = /^(FL\d{3}) REPORTED$/.exec(rest);
    const when = `${dayMonth(stamp.date)} ${clock(stamp.time)} UTC`;
    return {
      words: `Erupted ${when}${height ? `, reported to ${height[1]}` : ''}`,
      note: NOTES.eruption,
      parts: [
        part(
          stamp.text,
          'Eruption time',
          file.take(/<metce:eruptionDate>[^<]*<\/metce:eruptionDate>/),
        ),
        part(rest, 'Rest of the text, kept as written', file.take(anyLeaf(rest))),
      ],
    };
  },
};

const ASH_TIME: LineRule = {
  label: /(?:OBS|EST) VA DTG/,
  read: (value, { file }) => {
    const stamp = stampOf(value);
    return stamp
      ? {
          words: `Observed on the ${stampWords(stamp)}`,
          parts: [
            part(
              stamp.text,
              'Observation time',
              stampSlice(file.block('iwxxm:observation'), stamp),
            ),
          ],
        }
      : null;
  },
};

/** Movement of an ash cloud: parts and words. */
function ashMovement(value: string, region: XmlRegion) {
  const match = new RegExp(`MOV (${COMPASS_CODE}) (\\d{1,3})(KT|KMH)`).exec(value);
  if (!match) {
    return { words: '', parts: [] as BreakdownPart[] };
  }
  const [, point, speed, unit] = match as unknown as [string, string, string, string];
  const degrees = compassDegrees(point);
  const [short] = SPEED_UNITS[unit]!;
  return {
    words: `, moving ${compassWords(point)} at ${Number(speed)} ${short}`,
    parts: [
      part(
        `MOV ${point}`,
        `Towards ${degrees}°`,
        region.take(leafNumber('iwxxm:directionOfMotion', degrees)),
      ),
      part(
        `${speed}${unit}`,
        `${Number(speed)} ${short}`,
        region.take(leafNumber('iwxxm:speedOfMotion', Number(speed))),
      ),
    ],
  };
}

const OBSERVED_CLOUD: LineRule = {
  label: /(?:OBS|EST) VA CLD/,
  read: (value, { file }) => {
    const layer = ashLayer(value);
    if (!layer) {
      return null;
    }
    const region = file.block('iwxxm:observation');
    const area = areaPart(value, region);
    const movement = ashMovement(value, region);
    return {
      words: `Ash ${layer.words}${movement.words}`,
      note: NOTES.closedArea,
      parts: [
        ...observedLayerParts(layer, region),
        ...(area ? [area] : []),
        ...movement.parts,
      ],
    };
  },
};

const FORECAST_CLOUD: LineRule = {
  label: /FCST VA CLD \+\d+ HR/,
  read: (value, context, label) => {
    const stamp = stampOf(value);
    if (!stamp) {
      return null;
    }
    const region = forecastBlock(context, 'iwxxm:forecast', label);
    const when = `${ordinal(stamp.day)} ${clock(stamp.time)} UTC`;
    const time = part(stamp.text, 'Forecast time', stampSlice(region, stamp));
    if (value.includes('NO VA EXP')) {
      const none = region.take(/status="NO_VOLCANIC_ASH_EXPECTED"/);
      return {
        words: `${when}: no ash expected`,
        parts: [time, part('NO VA EXP', 'No volcanic ash expected', none)],
      };
    }
    const layer = ashLayer(value);
    if (!layer) {
      return null;
    }
    const area = areaPart(value, region);
    return {
      words: `${when}: ash ${layer.words}`,
      parts: [time, ...forecastLayerParts(layer, region), ...(area ? [area] : [])],
    };
  },
};

const COLOURS: Record<string, [string, string]> = {
  CURRENT: ['Colour code now', 'iwxxm:currentColourCode'],
  PREVIOUS: ['Colour code before', 'iwxxm:previousColourCode'],
  AVIATION: ['Colour code', 'iwxxm:colourCode'],
};

const COLOUR: LineRule = {
  label: /(CURRENT|PREVIOUS|AVIATION) COLOUR CODE/,
  read: (value, { file }, label) => {
    const [words, element] = COLOURS[label.split(' ')[0]!]!;
    return {
      words: `${words}: ${value.toLowerCase()}`,
      parts: [part(value, 'Aviation colour code', file.take(codeLink(element, value)))],
    };
  },
};

const ASH_HEIGHT: LineRule = {
  label: /VA CLD HGT/,
  read: (value, { file }) => {
    const match = /^(\d+(?:\.\d+)?)(KM|M|FT) AMSL$/.exec(value);
    if (!match) {
      return null;
    }
    const [, amount, unit] = match as unknown as [string, string, string];
    const names: Record<string, [string, string, number]> = {
      KM: ['km', 'kilometres', 1000],
      M: ['m', 'metres', 1],
      FT: ['ft', 'feet', 1],
    };
    const [short, long, factor] = names[unit]!;
    const region = file.block('iwxxm:feature', 1);
    return {
      words: `Ash cloud top ${grouped(Number(amount))} ${short} above mean sea level`,
      parts: [
        part(
          `${amount}${unit}`,
          `${grouped(Number(amount))} ${long}`,
          metresSlice(region, 'iwxxm:elevation', Number(amount) * factor),
        ),
        part(
          'AMSL',
          'Above mean sea level',
          region.take(/<iwxxm:verticalReference>MSL<\/iwxxm:verticalReference>/),
        ),
      ],
    };
  },
};

const ASH_MOVEMENT: LineRule = {
  label: /MOV/,
  read: (value) =>
    new RegExp(`^(?:${COMPASS_CODE})$`).test(value)
      ? {
          words: `Ash moving ${compassWords(value)}`,
          parts: [
            part(
              value,
              `Towards the ${compassWords(value)}, ${compassDegrees(value)}°`,
              null,
            ),
          ],
        }
      : null,
};

const ACTIVITY: LineRule = {
  label: /ACT STS/,
  read: (value, { file }) => ({
    words: `Activity: ${value.toLowerCase().replace(/\bact\b/, 'activity')}`,
    parts: [
      part(
        value,
        'Activity of the volcano',
        file.take(/<iwxxm:activityStatus>[^<]*<\/iwxxm:activityStatus>/),
      ),
    ],
  }),
};

/** Text of the satellite names that people know in capitals and lower case. */
const sourceWords = (value: string) =>
  /^(?:HIMAWARI|METEOSAT)-\d+$/.test(value)
    ? `Source: ${nameCase(value)} satellite`
    : `Source: ${value}`;

/** Lines of VAA and VONA. */
export const ASH_LINES: LineRule[] = [
  VOLCANO,
  SOURCE_ELEVATION,
  ERUPTION,
  ASH_TIME,
  OBSERVED_CLOUD,
  FORECAST_CLOUD,
  COLOUR,
  ASH_HEIGHT,
  ACTIVITY,
  textLine(/AREA/, (value) => `State or region: ${nameCase(value)}`, 'State or region'),
  textLine(/INFO SOURCE/, sourceWords, 'Information source'),
  textLine(
    /ONSET/,
    (value) => `Start time: ${value === 'NIL' ? 'none given' : value}`,
    'Start of the eruption',
  ),
  textLine(
    /DUR/,
    (value) => `Duration: ${value === 'NIL' ? 'none given' : value}`,
    'Length of the eruption',
  ),
  textLine(
    /HGT SOURCE/,
    (value) => `Height seen by: ${value.toLowerCase().replace(/\bgrd\b/, 'ground')}`,
    'Source of the height',
  ),
  textLine(/CTC/, () => 'Contact details', 'Contact details'),
  textLine(
    /SVO/,
    (value) => `Volcano observatory ${capital(value)}`,
    'State volcano observatory',
  ),
];

/** Movement line of VONA. */
export const NOTICE_LINES: LineRule[] = [ASH_MOVEMENT];
