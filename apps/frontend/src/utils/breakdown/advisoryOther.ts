/**
 * Lines of tropical cyclone and space weather advisories.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import type { LineRule } from './advisoryLine';
import { forecastBlock, textLine } from './advisoryLine';
import { stampOf, stampSlice, stampWords } from './advisoryParts';
import { circleFound, pointSlice } from './hazardArea';
import { limitSlice } from './hazardHeight';
import { STRENGTH_CHANGES } from './hazardTerms';
import { POINT, positionWords } from './position';
import { NOTES } from './sharedRules';
import {
  COMPASS_CODE,
  SPEED_UNITS,
  clock,
  compassDegrees,
  compassWords,
  nameCase,
  ordinal,
} from './terms';
import { codeLink, leaf, leafNumber, part } from './xmlRegion';

const WEST_NOTE = `${NOTES.position} West is negative.`;

/** Rule for a cyclone position: observed, or for a forecast hour. */
function positionLine(label: RegExp, isForecast: boolean): LineRule {
  return {
    label,
    read: (value, context, name) => {
      const stamp = stampOf(value);
      const point = new RegExp(POINT).exec(value)?.[0];
      if (!stamp || !point) {
        return null;
      }
      const region = isForecast
        ? forecastBlock(context, 'iwxxm:forecast', name)
        : context.file.block('iwxxm:observation');
      const words = `${positionWords(point)} on the ${stampWords(stamp)}`;
      return {
        words: isForecast ? words : `At ${words}`,
        note: WEST_NOTE,
        parts: [
          part(
            stamp.text,
            isForecast ? 'Forecast time' : 'Observation time',
            stampSlice(region, stamp),
          ),
          part(
            point,
            isForecast ? 'Forecast position' : 'Centre position',
            pointSlice(region, point),
          ),
        ],
      };
    },
  };
}

const CLOUD: LineRule = {
  label: /CB/,
  read: (value, { file }) => {
    if (!/^WI \d+(?:NM|KM) OF TC CENTRE/.test(value)) {
      return null;
    }
    const circle = circleFound(value, file);
    const top = /TOP (?:ABV )?(FL\d{3})/.exec(value);
    const within = circle.words.replace(' of the cyclone centre', '');
    const words = `Cumulonimbus ${within.toLowerCase().replace(/ (nm)$/, ' NM')}`;
    if (!top) {
      return { words, parts: circle.parts };
    }
    const level = Number(String(top[1]).slice(2));
    return {
      words: `${words}, tops ${top[1]}`,
      parts: [
        ...circle.parts,
        part(
          top[0],
          `Tops at flight level ${level}`,
          limitSlice(file, 'aixm:upperLimit', String(top[1])),
        ),
      ],
    };
  },
};

const MOVEMENT: LineRule = {
  label: /MOV/,
  read: (value, { file }) => {
    const match = new RegExp(`^(${COMPASS_CODE}) (\\d{1,3})(KT|KMH)$`).exec(value);
    if (!match) {
      return null;
    }
    const [, point, speed, unit] = match as unknown as [string, string, string, string];
    const [short] = SPEED_UNITS[unit]!;
    const degrees = compassDegrees(point);
    return {
      words: `Moving ${compassWords(point)} at ${Number(speed)} ${short}`,
      parts: [
        part('MOV', 'Moving', file.take(leaf('iwxxm:movement', 'MOVING'))),
        part(
          point,
          `Towards ${degrees}°`,
          file.take(leafNumber('iwxxm:movementDirection', degrees)),
        ),
        part(
          `${speed}${unit}`,
          `${Number(speed)} ${short}`,
          file.take(leafNumber('iwxxm:movementSpeed', Number(speed))),
        ),
      ],
    };
  },
};

const STRENGTH: LineRule = {
  label: /INTST CHANGE/,
  read: (value, { file }) => {
    const change = STRENGTH_CHANGES[value];
    if (!change) {
      return null;
    }
    const [words, meaning, code] = change;
    return {
      words,
      parts: [part(value, meaning, file.take(leaf('iwxxm:intensityChange', code)))],
    };
  },
};

const PRESSURE: LineRule = {
  label: /C/,
  read: (value, { file }) => {
    const match = /^(\d{3,4})HPA$/.exec(value);
    if (!match) {
      return null;
    }
    const pressure = Number(match[1]);
    return {
      words: `Central pressure ${pressure} hPa`,
      parts: [
        part(
          String(match[1]),
          String(pressure),
          file.take(leafNumber('iwxxm:centralPressure', pressure)),
        ),
        part(
          'HPA',
          'Unit: hectopascals',
          file.take(/<iwxxm:centralPressure (uom="hPa")/),
        ),
      ],
    };
  },
};

/** Speed and unit of a maximum wind line. */
const windOf = (value: string) => {
  const match = /^(\d{1,3})(KT|MPS|KMH)$/.exec(value);
  return match && { speed: Number(match[1]), unit: String(match[2]) };
};

const MAX_WIND: LineRule = {
  label: /MAX WIND/,
  read: (value, { file }) => {
    const wind = windOf(value);
    if (!wind) {
      return null;
    }
    const { speed, unit } = wind;
    const [short, name] = SPEED_UNITS[unit]!;
    const region = file.block('iwxxm:observation');
    return {
      words: `Maximum wind ${speed} ${short}`,
      parts: [
        part(
          String(speed),
          String(speed),
          region.take(leafNumber('iwxxm:maximumSurfaceWindSpeed', speed)),
        ),
        part(
          unit,
          `Unit: ${name}`,
          region.take(/<iwxxm:maximumSurfaceWindSpeed (uom="[^"]*")/),
        ),
      ],
    };
  },
};

const FORECAST_WIND: LineRule = {
  label: /FCST MAX WIND \+\d+ HR/,
  read: (value, context, label) => {
    const wind = windOf(value);
    if (!wind) {
      return null;
    }
    const [short, name] = SPEED_UNITS[wind.unit]!;
    const region = forecastBlock(context, 'iwxxm:forecast', label);
    return {
      words: `Maximum wind ${wind.speed} ${short}`,
      parts: [
        part(
          value,
          `${wind.speed} ${name}`,
          region.take(leafNumber('iwxxm:maximumSurfaceWindSpeed', wind.speed)),
        ),
      ],
    };
  },
};

const EFFECTS: Record<string, string> = {
  'HF COM': 'HF radio communication',
  SATCOM: 'Satellite communication',
  GNSS: 'Satellite navigation',
  RADIATION: 'Radiation at flight levels',
};

const EFFECT: LineRule = {
  label: /SWX EFFECT/,
  read: (value, { file }) => {
    const words = EFFECTS[value] ?? value;
    const code = value.replace(/ /g, '_');
    return {
      words: `Effect: ${words}`,
      parts: [part(value, words, file.take(leaf('iwxxm:effect', code)))],
    };
  },
};

const PLACES: Record<string, string> = {
  HNH: 'High latitudes, northern hemisphere',
  MNH: 'Middle latitudes, northern hemisphere',
  EQN: 'Equatorial latitudes, northern hemisphere',
  EQS: 'Equatorial latitudes, southern hemisphere',
  MSH: 'Middle latitudes, southern hemisphere',
  HSH: 'High latitudes, southern hemisphere',
  DAYSIDE: 'Side of the Earth in daylight',
  NIGHTSIDE: 'Side of the Earth in darkness',
};

const PLACE_WORDS: Record<string, string> = {
  HNH: 'high latitudes north',
  MNH: 'middle latitudes north',
  EQN: 'equator north',
  EQS: 'equator south',
  MSH: 'middle latitudes south',
  HSH: 'high latitudes south',
  DAYSIDE: 'dayside',
  NIGHTSIDE: 'nightside',
};

const STRENGTHS: Record<string, string> = { MOD: 'Moderate', SEV: 'Severe' };

/** Words of a value that a list names. */
const codesIn = (value: string, list: Record<string, string>) =>
  value.split(' ').filter((word) => word in list);

const SPACE_WEATHER: LineRule = {
  label: /OBS SWX|FCST SWX(?: \+\d+ HR)?/,
  read: (value, context, label) => {
    const stamp = stampOf(value);
    if (!stamp) {
      return null;
    }
    const region = forecastBlock(context, 'iwxxm:analysis', label);
    const when = `${ordinal(stamp.day)} ${clock(stamp.time)} UTC`;
    const observed = label.startsWith('OBS');
    const time = part(
      stamp.text,
      observed ? 'Observation time' : 'Forecast time',
      stampSlice(region, stamp),
    );
    if (value.includes('NO SWX EXP')) {
      const none = region.take(/<iwxxm:intensityAndRegion nilReason="[^"]*"\/>/);
      return {
        words: `${when}: no space weather expected`,
        parts: [time, part('NO SWX EXP', 'No space weather expected', none)],
      };
    }
    const strengths = codesIn(value, STRENGTHS);
    const places = codesIn(value, PLACES);
    const range = /[EW]\d{3,5} - [EW]\d{3,5}/.exec(value);
    const summary = [
      ...strengths.map((code) => String(STRENGTHS[code]).toLowerCase()),
      ...places.map((code) => PLACE_WORDS[code]),
    ].join(', ');
    return {
      words: `${when}: ${summary}`,
      parts: [
        time,
        ...strengths.map((code) =>
          part(
            code,
            String(STRENGTHS[code]),
            region.take(leaf('iwxxm:intensity', code)),
          ),
        ),
        ...places.map((code) =>
          part(
            code,
            String(PLACES[code]),
            region.take(codeLink('iwxxm:locationIndicator', code)),
          ),
        ),
        ...(range ? [part(range[0], 'Between these longitudes', null)] : []),
      ],
    };
  },
};

/** Lines of TCA. */
export const CYCLONE_LINES: LineRule[] = [
  textLine(/TC/, (value) => `Tropical cyclone ${nameCase(value)}`, 'Name'),
  positionLine(/OBS PSN/, false),
  CLOUD,
  MOVEMENT,
  STRENGTH,
  PRESSURE,
  MAX_WIND,
  positionLine(/FCST PSN \+\d+ HR/, true),
  FORECAST_WIND,
];

/** Lines of SWXA. */
export const SPACE_WEATHER_LINES: LineRule[] = [EFFECT, SPACE_WEATHER];
