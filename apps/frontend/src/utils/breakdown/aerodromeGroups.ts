/**
 * Weather groups of METAR, SPECI and TAF: wind, visibility, weather, cloud,
 * temperature and pressure.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import type { Rule, RuleContext } from './segment';
import { NOTES } from './sharedRules';
import {
  CLOUD_AMOUNTS,
  CLOUD_TYPES,
  SPEED_UNITS,
  WEATHER_CODE,
  capital,
  compassDegrees,
  compassWords,
  grouped,
  signedNumber,
  signedWords,
  weatherParts,
  weatherWords,
} from './terms';
import type { BreakdownPart } from './types';
import { codeLink, leaf, leafNumber, nilElement, part, sharedParts } from './xmlRegion';

/** Rule for a group with one meaning and one piece of the file. */
function plain(
  find: RegExp,
  words: string,
  meaning: string,
  pattern: RegExp,
  note?: string,
): Rule {
  return {
    find,
    read: ([text], { scope }) => ({
      words,
      note,
      parts: [part(String(text), meaning, scope.take(pattern))],
    }),
  };
}

/** Direction part of a wind group, and its words. */
function windFrom(direction: string, calm: boolean, { scope }: RuleContext) {
  if (direction === 'VRB') {
    const slice = scope.take(/variableWindDirection="true"/);
    return {
      words: 'from varying directions',
      part: part(direction, 'Direction varies', slice),
    };
  }
  const value = Number(direction);
  const slice = scope.take(leafNumber('iwxxm:meanWindDirection', value));
  return {
    words: `from ${value}°`,
    part: part(direction, calm ? 'No direction' : `From ${value}°`, slice),
  };
}

const WIND: Rule = {
  find: /(\d{3}|VRB)(P?)(\d{2,3})(?:G(P?)(\d{2,3}))?(KT|MPS|KMH)/,
  read: ([, direction, over, speed, , gust, unit], context) => {
    const [short, name, code] = SPEED_UNITS[String(unit)]!;
    const mean = Number(speed);
    const calm = mean === 0;
    const from = windFrom(String(direction), calm, context);
    const { scope } = context;
    const more = over ? 'more than ' : '';
    const parts: BreakdownPart[] = [
      from.part,
      part(
        `${over}${speed}`,
        calm ? 'Calm' : `Mean speed ${more}${mean} ${short}`,
        scope.take(leafNumber('iwxxm:meanWindSpeed', mean)),
      ),
    ];
    if (gust) {
      parts.push(
        part(
          `G${gust}`,
          `Gusts ${Number(gust)} ${short}`,
          scope.take(leafNumber('iwxxm:windGustSpeed', Number(gust))),
        ),
      );
    }
    parts.push(
      part(
        String(unit),
        `Unit: ${name}`,
        scope.take(
          new RegExp(`<iwxxm:meanWindSpeed (uom="${code.replace(/[[\]]/g, '\\$&')}")`),
        ),
      ),
    );
    const gusts = gust ? `, gusts ${Number(gust)} ${short}` : '';
    return {
      words: calm
        ? 'Calm wind'
        : `Wind ${from.words} at ${more}${mean} ${short}${gusts}`,
      parts,
    };
  },
};

const WIND_RANGE: Rule = {
  find: /(\d{3})V(\d{3})/,
  read: ([, low, high], { scope }) => {
    const [from, to] = [Number(low), Number(high)];
    return {
      words: `Wind direction varies from ${from}° to ${to}°`,
      parts: [
        part(
          String(low),
          `Lowest direction ${from}°`,
          scope.take(leafNumber('iwxxm:extremeCounterClockwiseWindDirection', from)),
        ),
        part(
          String(high),
          `Highest direction ${to}°`,
          scope.take(leafNumber('iwxxm:extremeClockwiseWindDirection', to)),
        ),
      ],
    };
  },
};

const FAR_VISIBILITY: Rule = {
  find: /9999/,
  read: (_match, { scope }) => ({
    words: 'Visibility 10 km or more',
    note: NOTES.farVisibility,
    parts: [
      part(
        '9999',
        '10 km or more',
        scope.take(leafNumber('iwxxm:prevailingVisibility', 10000)),
      ),
      part(
        '',
        '“Or more” gets its own element',
        scope.take(leaf('iwxxm:prevailingVisibilityOperator', 'ABOVE')),
      ),
    ],
  }),
};

const VISIBILITY: Rule = {
  find: /(\d{4})(N|NE|E|SE|S|SW|W|NW)?/,
  read: ([, metres, point], { scope }) => {
    const value = Number(metres);
    const text = grouped(value);
    if (!point) {
      return {
        words: `Visibility ${text} m`,
        parts: [
          part(
            String(metres),
            `${text} metres`,
            scope.take(leafNumber('iwxxm:prevailingVisibility', value)),
          ),
        ],
      };
    }
    const degrees = compassDegrees(point);
    return {
      words: `Lowest visibility ${text} m to the ${compassWords(point)}`,
      parts: [
        part(
          String(metres),
          `${text} metres`,
          scope.take(leafNumber('iwxxm:minimumVisibility', value)),
        ),
        part(
          point,
          `Towards the ${compassWords(point)}, ${degrees}°`,
          scope.take(leafNumber('iwxxm:minimumVisibilityDirection', degrees)),
        ),
      ],
    };
  },
};

const MILES: Rule = {
  find: /[PM]?(?:\d{1,2}\s+)?\d{1,2}(?:\/\d{1,2})?SM/,
  read: ([text], { scope }) => {
    const miles = String(text).replace(/\s+/g, ' ');
    const limits: Record<string, string> = { P: 'more than ', M: 'less than ' };
    const limit = limits[miles.charAt(0)] ?? '';
    const amount = miles.replace(/^[PM]|SM$/g, '');
    const words = `${limit}${amount} statute mile${/^(?:1|\d\/\d+)$/.test(amount) ? '' : 's'}`;
    return {
      words: `Visibility ${words}`,
      note: NOTES.miles,
      parts: [
        part(
          miles,
          capital(words),
          scope.take(
            /<iwxxm:prevailingVisibility [^>]*>\d+<\/iwxxm:prevailingVisibility>/,
          ),
        ),
      ],
    };
  },
};

const TENDENCIES: Record<string, [string, string]> = {
  U: ['improving', 'UPWARD'],
  D: ['getting worse', 'DOWNWARD'],
  N: ['no change', 'NO_CHANGE'],
};

const RUNWAY_RANGE: Rule = {
  find: /R(\d{2}[LCR]?)\/([PM]?)(\d{4})([UDN])?/,
  read: ([, runway, limit, metres, tendency], context) => {
    const block = context.scope.block('iwxxm:rvr', context.blocks);
    context.blocks += 1;
    const value = Number(metres);
    const text = grouped(value);
    const more = limit === 'P' ? 'more than ' : limit === 'M' ? 'less than ' : '';
    const range = `${more}${text} metres`;
    const parts = [
      part(
        `R${runway}`,
        `Runway ${runway}`,
        block.take(leaf('aixm:designator', runway!)),
      ),
      part(
        `${limit}${metres}`,
        range.charAt(0).toUpperCase() + range.slice(1),
        block.take(leafNumber('iwxxm:meanRVR', value)),
      ),
    ];
    const change = tendency ? TENDENCIES[tendency] : undefined;
    if (change) {
      const meaning = change[0].charAt(0).toUpperCase() + change[0].slice(1);
      parts.push(
        part(
          String(tendency),
          meaning,
          block.take(new RegExp(`pastTendency="${change[1]}"`)),
        ),
      );
    }
    return {
      words: `Runway ${runway} visual range ${more}${text} m${change ? `, ${change[0]}` : ''}`,
      parts,
    };
  },
};

const WEATHER: Rule = {
  find: new RegExp(`(RE)?${WEATHER_CODE}`),
  read: ([, recent, intensity = '', descriptor = '', phenomena = ''], context) => {
    if (!descriptor && !phenomena) {
      return null;
    }
    const code = `${intensity}${descriptor}${phenomena}`;
    const names = weatherParts(intensity, descriptor, phenomena);
    const { scope } = context;
    if (recent) {
      const core = weatherWords('', descriptor, phenomena).replace('Moderate ', '');
      return {
        words: `Recent ${core.charAt(0).toLowerCase()}${core.slice(1)}`,
        parts: sharedParts(
          [['RE', 'In the past hour, not now'], ...names],
          scope.take(codeLink('iwxxm:recentWeather', code)),
        ),
      };
    }
    return {
      words: weatherWords(intensity, descriptor, phenomena),
      note: NOTES.weather,
      parts: sharedParts(
        names,
        scope.take(codeLink('iwxxm:(?:presentWeather|weather)', code)),
      ),
    };
  },
};

const CLOUD: Rule = {
  find: /(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?/,
  read: ([, amount, base, type], { scope }) => {
    const name = CLOUD_AMOUNTS[String(amount)]!;
    const feet = Number(base) * 100;
    const parts = [
      part(String(amount), name, scope.take(codeLink('iwxxm:amount', String(amount)))),
      part(
        String(base),
        `Base ${grouped(feet)} ft`,
        scope.take(leafNumber('iwxxm:base', feet)),
      ),
    ];
    const kind = type ? CLOUD_TYPES[type] : undefined;
    if (type && kind) {
      parts.push(part(type, kind, scope.take(codeLink('iwxxm:cloudType', type))));
    }
    return {
      words: `${name} at ${grouped(feet)} ft${kind ? `, ${kind.toLowerCase()}` : ''}`,
      note: NOTES.cloudBase,
      parts,
    };
  },
};

const VERTICAL_VISIBILITY: Rule = {
  find: /VV(\d{3})/,
  read: ([, height], { scope }) => {
    const feet = Number(height) * 100;
    return {
      words: `Vertical visibility ${grouped(feet)} ft`,
      parts: [
        part('VV', 'Sky hidden', scope.take(/<iwxxm:verticalVisibility [^>]*>/)),
        part(
          String(height),
          `${grouped(feet)} ft`,
          scope.take(leafNumber('iwxxm:verticalVisibility', feet)),
        ),
      ],
    };
  },
};

const TEMPERATURES: Rule = {
  find: /(M?\d{2})\/(M?\d{2})/,
  read: ([, air, dew], { scope }) => {
    const [warm, cool] = [signedNumber(String(air)), signedNumber(String(dew))];
    const [airWords, dewWords] = [signedWords(warm), signedWords(cool)];
    return {
      words: `Air ${airWords} °C, dew point ${dewWords} °C`,
      parts: [
        part(
          String(air),
          `Air ${airWords} °C`,
          scope.take(leafNumber('iwxxm:airTemperature', warm)),
        ),
        part(
          String(dew),
          `Dew point ${dewWords} °C`,
          scope.take(leafNumber('iwxxm:dewpointTemperature', cool)),
        ),
      ],
    };
  },
};

const QNH: Rule = {
  find: /Q(\d{4})/,
  read: ([, value], { scope }) => ({
    words: `QNH ${Number(value)} hPa`,
    parts: [
      part('Q', 'Pressure at sea level (QNH), hPa', scope.take(/<iwxxm:qnh [^>]*>/)),
      part(
        String(value),
        String(Number(value)),
        scope.take(leafNumber('iwxxm:qnh', Number(value))),
      ),
    ],
  }),
};

const ALTIMETER: Rule = {
  find: /A(\d{2})(\d{2})/,
  read: ([, whole, rest], { scope }) => ({
    words: `QNH ${whole}.${rest} inHg`,
    note: NOTES.pressure,
    parts: [
      part(
        'A',
        'Pressure at sea level (QNH), inches of mercury',
        scope.take(/<iwxxm:qnh [^>]*>/),
      ),
      part(
        `${whole}${rest}`,
        `${whole}.${rest}`,
        scope.take(/<iwxxm:qnh [^>]*>[\d.]+<\/iwxxm:qnh>/),
      ),
    ],
  }),
};

const WIND_SHEAR: Rule = {
  find: /WS\s+(ALL\s+RWY|R(?:WY)?(\d{2}[LCR]?))/,
  read: ([, place, runway], { scope }) => {
    const block = scope.block('iwxxm:windShear');
    return {
      words: runway ? `Wind shear on runway ${runway}` : 'Wind shear on all runways',
      parts: [
        part('WS', 'Wind shear', block.take(/<iwxxm:windShear>/)),
        runway
          ? part(
              String(place),
              `Runway ${runway}`,
              block.take(leaf('aixm:designator', runway)),
            )
          : part('ALL RWY', 'All runways', block.take(/allRunways="true"/)),
      ],
    };
  },
};

const SEA: Rule = {
  find: /W(M?\d{2})\/S(\d)/,
  read: ([, water, state], { scope }) => {
    const value = signedNumber(String(water));
    return {
      words: `Sea ${signedWords(value)} °C, sea state ${state}`,
      parts: [
        part(
          `W${water}`,
          `Sea surface ${signedWords(value)} °C`,
          scope.take(leafNumber('iwxxm:seaSurfaceTemperature', value)),
        ),
        part(
          `S${state}`,
          `Sea state ${state}`,
          scope.take(codeLink('iwxxm:seaState', String(state))),
        ),
      ],
    };
  },
};

const MISSING_TEMPERATURES: Rule = {
  find: /\/{5}/,
  read: (_match, { scope }) => ({
    words: 'Temperatures not measured',
    note: NOTES.empty,
    parts: [
      part('//', 'No air temperature', scope.take(nilElement('iwxxm:airTemperature'))),
      part('//', 'No dew point', scope.take(nilElement('iwxxm:dewpointTemperature'))),
    ],
  }),
};

/** Groups of the weather itself, in the order they are tried. */
export const WEATHER_GROUP_RULES: Rule[] = [
  WIND,
  WIND_RANGE,
  plain(
    /\/{5}(?:KT|MPS)/,
    'Wind not measured',
    'No value',
    nilElement('iwxxm:surfaceWind'),
    NOTES.empty,
  ),
  plain(
    /CAVOK/,
    'Cloud and visibility OK',
    '10 km or more, no low cloud, no weather',
    /cloudAndVisibilityOK="true"/,
  ),
  FAR_VISIBILITY,
  VISIBILITY,
  MILES,
  MISSING_TEMPERATURES,
  plain(
    /\/{4}/,
    'Visibility not measured',
    'No value',
    nilElement('iwxxm:visibility'),
    NOTES.empty,
  ),
  RUNWAY_RANGE,
  CLOUD,
  VERTICAL_VISIBILITY,
  plain(
    /NSC/,
    'No significant cloud',
    'No cloud that matters for operations',
    nilElement('iwxxm:cloud'),
    NOTES.empty,
  ),
  plain(
    /NCD/,
    'No cloud detected',
    'The automatic station saw no cloud',
    nilElement('iwxxm:cloud'),
    NOTES.empty,
  ),
  plain(
    /NSW/,
    'No significant weather',
    'The weather ends',
    nilElement('iwxxm:weather'),
    NOTES.empty,
  ),
  TEMPERATURES,
  QNH,
  ALTIMETER,
  plain(/Q\/{4}/, 'QNH not measured', 'No value', nilElement('iwxxm:qnh'), NOTES.empty),
  WIND_SHEAR,
  SEA,
  WEATHER,
];
