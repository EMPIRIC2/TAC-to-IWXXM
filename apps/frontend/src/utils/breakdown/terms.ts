/**
 * Plain words for the codes and numbers in a TAC report.
 * [Corpus: fr FR-108] [Corpus: ui-style §Breakdown]
 */

/** Cloud amounts. */
export const CLOUD_AMOUNTS: Record<string, string> = {
  FEW: 'Few clouds',
  SCT: 'Scattered clouds',
  BKN: 'Broken clouds',
  OVC: 'Overcast',
};

/** Cloud types a report can name. */
export const CLOUD_TYPES: Record<string, string> = {
  CB: 'Cumulonimbus',
  TCU: 'Towering cumulus',
};

const DESCRIPTORS: Record<string, [string, string, string]> = {
  // code: name, words before the weather, words after it
  MI: ['Shallow', 'shallow ', ''],
  BC: ['Patches', '', ' patches'],
  PR: ['Partial', 'partial ', ''],
  DR: ['Low drifting', 'low drifting ', ''],
  BL: ['Blowing', 'blowing ', ''],
  SH: ['Showers', '', ' showers'],
  TS: ['Thunderstorm', 'thunderstorm with ', ''],
  FZ: ['Freezing', 'freezing ', ''],
};

const PRECIPITATION: Record<string, string> = {
  DZ: 'Drizzle',
  RA: 'Rain',
  SN: 'Snow',
  SG: 'Snow grains',
  PL: 'Ice pellets',
  GR: 'Hail',
  GS: 'Small hail',
  UP: 'Unknown precipitation',
};

const PHENOMENA: Record<string, string> = {
  ...PRECIPITATION,
  IC: 'Ice crystals',
  BR: 'Mist',
  FG: 'Fog',
  FU: 'Smoke',
  VA: 'Volcanic ash',
  DU: 'Widespread dust',
  SA: 'Sand',
  HZ: 'Haze',
  PO: 'Dust whirls',
  SQ: 'Squalls',
  FC: 'Funnel cloud',
  SS: 'Sandstorm',
  DS: 'Duststorm',
};

const INTENSITIES: Record<string, string> = {
  '+': 'Heavy',
  '-': 'Light',
  VC: 'Near the airport',
};

/** Pattern of a weather code: intensity, descriptor, weather. */
export const WEATHER_CODE = `(\\+|-|VC)?(${Object.keys(DESCRIPTORS).join('|')})?((?:${Object.keys(PHENOMENA).join('|')}){0,3})`;

/**
 * First letter in upper case.
 * @example
 * // capital('light rain'); // 'Light rain'
 */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Name in lower case with capitals: `PIARCO` gives `Piarco`.
 * @example
 * // nameCase('PIARCO'); // 'Piarco'
 */
export const nameCase = (text: string) =>
  text.toLowerCase().replace(/(^|[\s-])[a-z]/g, (letter) => letter.toUpperCase());

/**
 * Whole number with separators: `1800` gives `1,800`.
 * @example
 * // grouped(1800); // '1,800'
 */
export const grouped = (value: number) => value.toLocaleString('en-US');

/**
 * Two-letter weather codes.
 * @example
 * // weatherCodes('RASN'); // ['RA', 'SN']
 */
function weatherCodes(text: string): string[] {
  return text.match(/../g) ?? [];
}

/**
 * Parts of a weather code with their names.
 * @example
 * // weatherParts('-', 'SH', 'RA'); // [['-', 'Light'], ['SH', 'Showers'], ['RA', 'Rain']]
 */
export function weatherParts(
  intensity: string,
  descriptor: string,
  phenomena: string,
): [string, string][] {
  const out: [string, string][] = [];
  if (intensity) {
    out.push([intensity, String(INTENSITIES[intensity])]);
  }
  if (descriptor) {
    out.push([descriptor, DESCRIPTORS[descriptor]![0]]);
  }
  for (const code of weatherCodes(phenomena)) {
    out.push([code, String(PHENOMENA[code])]);
  }
  return out;
}

/** Weather in words, without its intensity. */
function weatherCore(descriptor: string, phenomena: string): string {
  const names = weatherCodes(phenomena)
    .map((code) => String(PHENOMENA[code]).toLowerCase())
    .join(' and ');
  if (!descriptor) {
    return names;
  }
  const [name, before, after] = DESCRIPTORS[descriptor]!;
  return names ? `${before}${names}${after}` : name.toLowerCase();
}

/**
 * Weather in words.
 * @example
 * // weatherWords('-', 'SH', 'RA'); // 'Light rain showers'
 */
export function weatherWords(
  intensity: string,
  descriptor: string,
  phenomena: string,
): string {
  if (intensity === '+' && phenomena === 'FC') {
    return 'Tornado or waterspout';
  }
  const core = weatherCore(descriptor, phenomena);
  if (intensity === 'VC') {
    return `${capital(core)} near the airport`;
  }
  if (intensity) {
    return `${INTENSITIES[intensity]} ${core}`;
  }
  const falls = weatherCodes(phenomena).some((code) => code in PRECIPITATION);
  return falls ? `Moderate ${core}` : capital(core);
}

/**
 * Weather of a cause in brackets: `(BR)`.
 * @example
 * // causeWords('BR'); // 'Mist'
 */
export function causeWords(code: string): string {
  return PHENOMENA[code] ?? code;
}

const COMPASS = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
const POINT_NAMES: Record<string, string> = {
  N: 'north',
  E: 'east',
  S: 'south',
  W: 'west',
};

/** Pattern of a compass point. */
export const COMPASS_CODE = [...COMPASS].sort((a, b) => b.length - a.length).join('|');

/**
 * Compass point in words: `NNE` gives `north-north-east`.
 * @example
 * // compassWords('NNE'); // 'north-north-east'
 */
export const compassWords = (point: string) =>
  Array.from(point, (letter) => POINT_NAMES[letter]).join('-');

/**
 * Compass point in degrees: `W` gives 270, `N` gives 360.
 * @example
 * // compassDegrees('W'); // 270
 */
export const compassDegrees = (point: string) => COMPASS.indexOf(point) * 22.5 || 360;

/** Speed units: TAC code, short unit, unit name, IWXXM code. */
export const SPEED_UNITS: Record<string, [string, string, string]> = {
  KT: ['kt', 'knots', '[kn_i]'],
  MPS: ['m/s', 'metres per second', 'm/s'],
  KMH: ['km/h', 'kilometres per hour', 'km/h'],
};

/**
 * Number with a minus sign for `M`: `M02` gives -2.
 * @example
 * // signedNumber('M02'); // -2
 */
export const signedNumber = (text: string) =>
  Number(text.replace('M', '-').replace('-00', '0'));

/**
 * Number with a real minus sign, for words.
 * @example
 * // signedWords(-2); // '−2'
 */
export const signedWords = (value: number) => String(value).replace('-', '−');

/**
 * Day of the month: `23` gives `23rd`.
 * @example
 * // ordinal('23'); // '23rd'
 */
export function ordinal(day: string | number): string {
  const value = Number(day);
  const teen = value > 10 && value < 14;
  const end = ['st', 'nd', 'rd'][(value % 10) - 1];
  return `${value}${(!teen && end) || 'th'}`;
}

/**
 * Clock time: `1200` gives `12:00`.
 * @example
 * // clock('1200'); // '12:00'
 */
export const clock = (hhmm: string) =>
  `${hhmm.slice(0, 2)}:${hhmm.length > 2 ? hhmm.slice(2, 4) : '00'}`;

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

/**
 * Date in words: `20240923` gives `23 September`.
 * @example
 * // dayMonth('20240923'); // '23 September'
 */
export const dayMonth = (date: string) =>
  `${Number(date.slice(6, 8))} ${MONTHS[Number(date.slice(4, 6)) - 1]}`;
