/**
 * Rules for METAR, SPECI and TAF: the report's own groups and its change groups.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import { WEATHER_GROUP_RULES } from './aerodromeGroups';
import type { Rule, RuleContext } from './segment';
import { COMMON_RULES, NOTES, dayClock, dayTimeParts, timeSlice } from './sharedRules';
import { clock, ordinal, signedNumber, signedWords } from './terms';
import type { BreakdownPart } from './types';
import { leaf, leafNumber, part, tagStart } from './xmlRegion';

const REPORT_NAMES: Record<string, string> = {
  METAR: 'Routine airport weather report',
  SPECI: 'Special airport weather report',
  TAF: 'Airport forecast',
};

const REPORT: Rule = {
  find: /METAR|SPECI|TAF/,
  read: ([type], { file }) => {
    const words = REPORT_NAMES[String(type)]!;
    return {
      words,
      parts: [part(String(type), words, file.take(tagStart(`iwxxm:${type}`)))],
    };
  },
};

/** Rule for a word that sets one attribute of the report. */
function flag(find: RegExp, words: string, meaning: string, attribute: RegExp): Rule {
  return {
    find,
    read: ([text], { file }) => ({
      words,
      parts: [part(String(text), meaning, file.take(attribute))],
    }),
  };
}

const STATION: Rule = {
  find: /[A-Z][A-Z0-9]{3}/,
  read: ([code], context) => {
    if (context.seen.has('station') || code === 'AUTO') {
      return null;
    }
    context.seen.add('station');
    return {
      words: `Station ${code}`,
      note: NOTES.station,
      parts: [
        part(
          String(code),
          'ICAO location indicator',
          context.file.take(leaf('aixm:locationIndicatorICAO', String(code))),
        ),
        part(
          '',
          'Same code, used as the airport designator',
          context.file.take(leaf('aixm:designator', String(code))),
        ),
      ],
    };
  },
};

const REPORT_TIME: Rule = {
  find: /(\d{2})(\d{4})Z/,
  read: ([, day, time], { file }) => {
    const observed = file.block('iwxxm:observationTime');
    const isObserved = observed.end > observed.start;
    const region = isObserved ? observed : file.block('iwxxm:issueTime');
    return {
      words: `${isObserved ? 'Observed' : 'Issued'} on the ${dayClock(String(day), String(time))} UTC`,
      note: NOTES.date,
      parts: dayTimeParts(region, String(day), String(time)),
    };
  },
};

/** Words of a period inside a change group. */
function changePeriod(from: string[], to: string[]): string {
  const start = `${ordinal(from[0]!)}, ${clock(from[1]!)}`;
  const end =
    from[0] === to[0] ? clock(to[1]!) : `${ordinal(to[0]!)}, ${clock(to[1]!)}`;
  return `${start} to ${end} UTC`;
}

/** Meaning of the end of a change group. */
function changeEnd(from: string[], to: string[]): string {
  if (to[1] === '24') {
    return 'To 24:00, end of day';
  }
  return from[0] === to[0]
    ? `To ${clock(to[1]!)}`
    : `To the ${ordinal(to[0]!)}, ${clock(to[1]!)}`;
}

const PERIOD: Rule = {
  find: /(\d{2})(\d{2})\/(\d{2})(\d{2})/,
  read: (match, context) => {
    const [day, hour, endDay, endHour] = match.slice(1, 5) as [
      string,
      string,
      string,
      string,
    ];
    const inChange = context.level === 1;
    const region = inChange ? context.scope : context.file;
    const from = [day, hour];
    const to = [endDay, endHour];
    return {
      words: inChange
        ? changePeriod(from, to)
        : `Valid ${ordinal(day)} ${clock(hour)} to ${ordinal(endDay)} ${clock(endHour)} UTC`,
      parts: [
        part(
          `${day}${hour}`,
          inChange ? `From ${clock(hour)}` : `From the ${dayClock(day, hour)}`,
          timeSlice(region, 'gml:beginPosition', day, hour),
        ),
        part(
          `${endDay}${endHour}`,
          inChange ? changeEnd(from, to) : `To the ${dayClock(endDay, endHour)}`,
          timeSlice(region, 'gml:endPosition', endDay, endHour),
        ),
      ],
    };
  },
};

const EXTREMES = {
  X: ['Highest', 'maximum'],
  N: ['Lowest', 'minimum'],
} as const;

const EXTREME_TEMPERATURE: Rule = {
  find: /T([XN])(M?\d{2})\/(\d{2})(\d{2})Z/,
  read: ([, kind, degrees, day, hour], { scope }) => {
    const [name, element] = EXTREMES[kind as 'X' | 'N'];
    const value = signedNumber(String(degrees));
    const when = dayClock(String(day), String(hour));
    const times = scope.block(`iwxxm:${element}AirTemperatureTime`);
    return {
      words: `${name} temperature ${signedWords(value)} °C on the ${when} UTC`,
      parts: [
        part(
          `T${kind}${degrees}`,
          `${name} ${signedWords(value)} °C`,
          scope.take(leafNumber(`iwxxm:${element}AirTemperature`, value)),
        ),
        part(
          `${day}${hour}Z`,
          `On the ${when}`,
          timeSlice(times, 'gml:timePosition', String(day), String(hour)),
        ),
      ],
    };
  },
};

/** Move to the next change block of the file. */
function nextChange(context: RuleContext) {
  const isForecast = context.file.block('iwxxm:baseForecast');
  const name =
    isForecast.end > isForecast.start ? 'iwxxm:changeForecast' : 'iwxxm:trendForecast';
  context.scope = context.file.block(name, context.changes);
  context.changes += 1;
  context.level = 1;
  return context.scope;
}

const CHANGE_WORDS: Record<string, [string, string, string]> = {
  TEMPO: [
    'Temporary change',
    'For less than half the period',
    'TEMPORARY_FLUCTUATIONS',
  ],
  BECMG: ['Lasting change', 'Conditions change, then stay changed', 'BECOMING'],
};

const CHANGE: Rule = {
  find: /TEMPO|BECMG/,
  read: ([text], context) => {
    const [words, meaning, code] = CHANGE_WORDS[String(text)]!;
    const slice = nextChange(context).take(new RegExp(`changeIndicator="${code}"`));
    return {
      words,
      note: NOTES.change,
      parts: [part(String(text), meaning, slice)],
      level: 0,
    };
  },
};

const CHANCE: Rule = {
  find: /PROB(\d{2})(\s+TEMPO)?/,
  read: ([, percent, tempo], context) => {
    const slice = nextChange(context).take(/changeIndicator="PROBABILITY_[^"]*"/);
    const chance = `${percent}% chance`;
    const parts: BreakdownPart[] = [part(`PROB${percent}`, chance, slice)];
    if (tempo) {
      parts.push({
        ...part('TEMPO', 'For less than half the period', slice),
        same: slice !== null,
      });
    }
    return {
      words: tempo ? `${chance} of a temporary change` : chance,
      note: NOTES.change,
      parts,
      level: 0,
    };
  },
};

const FROM: Rule = {
  find: /FM(\d{2})(\d{4})/,
  read: ([, day, time], context) => {
    const scope = nextChange(context);
    const when = `From the ${dayClock(String(day), String(time))}`;
    return {
      words: `${when} UTC`,
      note: NOTES.change,
      parts: [
        part(
          'FM',
          'A full change from this time',
          scope.take(/changeIndicator="FROM"/),
        ),
        part(
          `${day}${time}`,
          when,
          timeSlice(scope, 'gml:beginPosition', String(day), String(time)),
        ),
      ],
      level: 0,
    };
  },
};

const TREND_TIMES: Record<string, [string, string]> = {
  FM: ['From', 'gml:beginPosition'],
  TL: ['Until', 'gml:endPosition'],
  AT: ['At', 'gml:timePosition'],
};

const TREND_TIME: Rule = {
  find: /(FM|TL|AT)(\d{4})/,
  read: ([text, kind, time], { scope }) => {
    const [name, element] = TREND_TIMES[String(kind)]!;
    const when = `${name} ${clock(String(time))}`;
    return {
      words: `${when} UTC`,
      parts: [
        part(String(text), when, timeSlice(scope, element, '\\d\\d', String(time))),
      ],
    };
  },
};

const NO_CHANGE: Rule = {
  find: /NOSIG/,
  read: (_match, { file }) => ({
    words: 'No significant change expected',
    note: NOTES.empty,
    parts: [
      part(
        'NOSIG',
        'No significant change in the next 2 hours',
        file.take(/<iwxxm:trendForecast nilReason="[^"]*\/noSignificantChange"\/>/),
      ),
    ],
  }),
};

const REMARKS: Rule = {
  find: /RMK[^=]*/,
  read: ([text], { file }) => ({
    words: 'Remarks',
    parts: [
      part(
        String(text).replace(/\s+/g, ' ').trim(),
        'Kept as a comment in the file',
        file.take(/<!-- RMK[\s\S]*?-->/),
      ),
    ],
    level: 0,
  }),
};

/** METAR, SPECI and TAF rules. */
export const AERODROME_RULES: Rule[] = [
  ...COMMON_RULES,
  REPORT,
  flag(/COR/, 'Correction', 'Corrects an earlier report', /reportStatus="CORRECTION"/),
  flag(/AMD/, 'Amendment', 'Replaces the earlier forecast', /reportStatus="AMENDMENT"/),
  flag(
    /AUTO/,
    'Automated report',
    'Made by an automatic station',
    /automatedStation="true"/,
  ),
  flag(
    /NIL/,
    'Report missing',
    'No report was made',
    /<iwxxm:(?:observation|baseForecast) nilReason="[^"]*"\/>/,
  ),
  flag(/CNL/, 'Cancelled', 'Cancels the forecast', /isCancelReport="true"/),
  STATION,
  REPORT_TIME,
  PERIOD,
  EXTREME_TEMPERATURE,
  NO_CHANGE,
  CHANGE,
  CHANCE,
  FROM,
  TREND_TIME,
  REMARKS,
  ...WEATHER_GROUP_RULES,
];
