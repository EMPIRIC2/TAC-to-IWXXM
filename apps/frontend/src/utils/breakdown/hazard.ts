/**
 * Rules for SIGMET and AIRMET.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import { AREA_RULES, pointSlice } from './hazardArea';
import { HEIGHT_RULES, heightWords } from './hazardHeight';
import { HAZARDS, QUALIFIERS, STRENGTH_CHANGES } from './hazardTerms';
import { POINT, positionWords } from './position';
import type { Rule, RuleContext } from './segment';
import { COMMON_RULES, NOTES, dayClock, timeSlice } from './sharedRules';
import {
  COMPASS_CODE,
  SPEED_UNITS,
  capital,
  causeWords,
  clock,
  compassDegrees,
  compassWords,
  grouped,
  nameCase,
} from './terms';
import type { Found, XmlSlice } from './types';
import { codeLink, leaf, leafNumber, part, sharedParts } from './xmlRegion';

const oneLine = (text: string | undefined) => String(text).replace(/\s+/g, ' ');

const TITLE: Rule = {
  find: /([A-Z]{4})\s+(SIGMET|AIRMET)\s+([A-Z]?\d{1,3})/,
  read: ([, unit, type, number], { file }) => ({
    words: `${type} number ${number} for ${unit}`,
    parts: [
      part(
        String(unit),
        'Air traffic services unit',
        file.take(leaf('aixm:designator', String(unit))),
      ),
      part(
        String(type),
        'Report type',
        file.take(new RegExp(`<iwxxm:\\w*${type}(?!\\w)`)),
      ),
      part(
        String(number),
        'Sequence number',
        file.take(leaf('iwxxm:sequenceNumber', String(number))),
      ),
    ],
  }),
};

const VALIDITY: Rule = {
  find: /VALID\s+(\d{2})(\d{4})\/(\d{2})(\d{4})/,
  read: (match, { file, seen }) => {
    const [day, time, endDay, endTime] = match.slice(1, 5) as [
      string,
      string,
      string,
      string,
    ];
    const period = file.block('iwxxm:validPeriod');
    return {
      words:
        day === endDay
          ? `Valid on the ${dayClock(day, time)} to ${clock(endTime)} UTC`
          : `Valid from the ${dayClock(day, time)} to the ${dayClock(endDay, endTime)} UTC`,
      note: seen.has('heading') ? '' : NOTES.noIssueTime,
      parts: [
        part(
          `${day}${time}`,
          `From the ${dayClock(day, time)}`,
          timeSlice(period, 'gml:beginPosition', day, time),
        ),
        part(
          `${endDay}${endTime}`,
          `To the ${dayClock(endDay, endTime)}`,
          timeSlice(period, 'gml:endPosition', endDay, endTime),
        ),
      ],
    };
  },
};

const WATCH_OFFICE: Rule = {
  find: /([A-Z]{4})\s*-/,
  read: ([, office], { file }) => ({
    words: `Watch office ${office}`,
    parts: [
      part(
        String(office),
        'Meteorological watch office',
        file
          .block('iwxxm:originatingMeteorologicalWatchOffice')
          .take(leaf('aixm:designator', String(office))),
      ),
      part('-', 'Ends the heading', null),
    ],
  }),
};

const REGION: Rule = {
  find: /([A-Z]{4})\s+((?:[A-Z]+\s+){1,5}?(FIR\/UIR|FIR|UIR|CTA))/,
  read: ([, code, name], { file }) => {
    const text = oneLine(name);
    const place = nameCase(text.replace(/\s+\S+$/, ''));
    const region = file.block('iwxxm:issuingAirTrafficServicesRegion');
    return {
      words: `${place} flight information region`,
      parts: [
        part(
          String(code),
          'Region code',
          region.take(leaf('aixm:designator', String(code))),
        ),
        part(text, 'Region name', region.take(leaf('aixm:name', text))),
      ],
    };
  },
};

/** Link to the hazard in the code list. */
const hazardLink = (code: string, { file }: RuleContext): XmlSlice | null =>
  file.take(codeLink('iwxxm:phenomenon', code));

const HAZARD: Rule = {
  find: new RegExp(
    `(${Object.keys(QUALIFIERS).join('|')})\\s+(${Object.keys(HAZARDS).join('|')})(\\s+\\(FZRA\\))?`,
  ),
  read: ([, qualifier, hazard, cause], context): Found => {
    const [name, meaning] = QUALIFIERS[String(qualifier)]!;
    const thing = HAZARDS[String(hazard)]!;
    const items: [string, string][] = [
      [String(qualifier), meaning],
      [String(hazard), capital(thing)],
    ];
    if (cause) {
      items.push(['(FZRA)', 'From freezing rain']);
    }
    const code = `${qualifier}_${hazard}${cause ? '_FZRA' : ''}`;
    return {
      words: `${name} ${thing}${cause ? ' from freezing rain' : ''}`,
      note: NOTES.twoWords,
      parts: sharedParts(items, hazardLink(code, context)),
    };
  },
};

/** Rule for a hazard with one code. */
function oneHazard(find: RegExp, words: string, code: string): Rule {
  return {
    find,
    read: ([text], context) => ({
      words,
      parts: [part(oneLine(text), words, hazardLink(code, context))],
    }),
  };
}

const SURFACE_WIND: Rule = {
  find: /SFC\s+WIND\s+(\d{3})\/(\d{2,3})(KT|MPS)/,
  read: ([, direction, speed, unit], context) => {
    const [from, value] = [Number(direction), Number(speed)];
    const [short] = SPEED_UNITS[String(unit)]!;
    const { scope } = context;
    return {
      words: `Surface wind from ${from}° at ${value} ${short}`,
      parts: [
        part('SFC WIND', 'Strong surface wind', hazardLink('SFC_WIND', context)),
        part(
          String(direction),
          `From ${from}°`,
          scope.take(leafNumber('iwxxm:surfaceWindDirection', from)),
        ),
        part(
          `${speed}${unit}`,
          `${value} ${short}`,
          scope.take(leafNumber('iwxxm:surfaceWindSpeed', value)),
        ),
      ],
    };
  },
};

const SURFACE_VISIBILITY: Rule = {
  find: /SFC\s+VIS\s+(\d{3,4})M(?:\s+(\(?)([A-Z]{2})\)?)?/,
  read: ([, metres, bracket, cause], context) => {
    const text = grouped(Number(metres));
    const { scope } = context;
    const parts = [
      part('SFC VIS', 'Low surface visibility', hazardLink('SFC_VIS', context)),
      part(
        `${metres}M`,
        `${text} metres`,
        scope.take(leafNumber('iwxxm:surfaceVisibility', Number(metres))),
      ),
    ];
    if (cause) {
      parts.push(
        part(
          bracket ? `(${cause})` : cause,
          causeWords(cause),
          scope.take(codeLink('iwxxm:surfaceVisibilityCause', cause)),
        ),
      );
    }
    const reason = cause ? ` in ${causeWords(cause).toLowerCase()}` : '';
    return { words: `Surface visibility ${text} m${reason}`, parts };
  },
};

const LOW_CLOUD: Rule = {
  find: /(BKN|OVC)\s+CLD\s+(SFC|\d{3,5})\/(ABV)?(\d{3,5})(FT|M)/,
  read: ([, amount, base, above, top, unit], context) => {
    const name = amount === 'BKN' ? 'Broken cloud' : 'Overcast cloud';
    const low = heightWords(String(base), String(unit));
    const high = heightWords(`${top}${unit}`);
    const { scope } = context;
    const lowest = base === 'SFC' ? 0 : Number(base);
    return {
      words: `${name} from ${low} to ${above ? 'above ' : ''}${high}`,
      parts: [
        part(`${amount} CLD`, name, hazardLink(`${amount}_CLD`, context)),
        part(
          String(base),
          `Base ${low}`,
          scope.take(leafNumber('iwxxm:cloudBase', lowest)),
        ),
        part(
          `${above ?? ''}${top}${unit}`,
          `Top ${above ? 'above ' : ''}${high}`,
          scope.take(leafNumber('iwxxm:cloudTop', Number(top))),
        ),
      ],
    };
  },
};

const CYCLONE: Rule = {
  find: new RegExp(`TC\\s+(?!CENTRE)([A-Z-]+)\\s+PSN\\s+(${POINT})(?:\\s+(CB))?`),
  read: ([, name, point, cloud], context) => {
    const place = oneLine(point);
    const { file, scope } = context;
    const parts = [
      part('TC', 'Tropical cyclone', hazardLink('TC', context)),
      part(
        String(name),
        'Name',
        file.take(new RegExp(leaf('metce:name', String(name)).source, 'i')),
      ),
      part(place, positionWords(place), pointSlice(scope, place)),
    ];
    if (cloud) {
      parts.push(part('CB', 'Cumulonimbus', null));
    }
    return {
      words: `Tropical cyclone ${nameCase(String(name))}${cloud ? ' with cumulonimbus' : ''}`,
      note: NOTES.area,
      parts,
    };
  },
};

const ASH: Rule = {
  find: new RegExp(
    `(?:VA\\s+)?ERUPTION\\s+(MT\\s+[A-Z' -]+?)\\s+PSN\\s+(${POINT})\\s+VA\\s+CLD`,
  ),
  read: ([, volcano, point], context) => {
    const name = oneLine(volcano);
    const place = oneLine(point);
    const source = context.file.block('iwxxm:eruptingVolcano');
    return {
      words: `Volcanic ash cloud from ${nameCase(name)}`,
      note: NOTES.area,
      parts: [
        part('VA CLD', 'Volcanic ash cloud', hazardLink('VA', context)),
        part(name, 'Volcano', source.take(leaf('metce:name', name))),
        part(place, positionWords(place), pointSlice(source, place)),
      ],
    };
  },
};

const OBSERVED: Rule = {
  find: /(OBS)(\s+AND\s+FCST)?(?:\s+AT\s+(\d{4})Z)?/,
  read: ([, , both, time], context) => {
    context.seen.add('status');
    const { scope } = context;
    const words = both ? 'Observed and forecast' : 'Observed';
    const parts = [
      part(
        both ? 'OBS AND FCST' : 'OBS',
        both ? 'Observed, and forecast to continue' : 'Observed, not forecast',
        scope.take(/timeIndicator="OBSERVATION"/),
      ),
    ];
    if (time) {
      parts.push(part(`${time}Z`, `${clock(time)} UTC`, instant(context, time)));
    }
    return { words: time ? `${words} at ${clock(time)} UTC` : words, parts };
  },
};

/** The date and time of an observation or a forecast. */
function instant({ scope }: RuleContext, time: string): XmlSlice | null {
  return scope.take(
    new RegExp(`<gml:timePosition>(\\d{4}-\\d\\d-\\d\\dT${clock(time)}:00Z)<`),
  );
}

const FORECAST: Rule = {
  find: /FCST(?:\s+AT\s+(\d{4})Z)?/,
  read: ([, time], context) => {
    const again = context.seen.has('status');
    context.seen.add('status');
    if (again) {
      context.scope = context.file.block('iwxxm:forecastPositionAnalysis');
    }
    const status = again
      ? part(
          'FCST',
          'Forecast position',
          context.scope.take(/<iwxxm:forecastPositionAnalysis>/),
        )
      : part(
          'FCST',
          'Forecast, not observed',
          context.scope.take(/timeIndicator="FORECAST"/),
        );
    if (!time) {
      return { words: 'Forecast', parts: [status] };
    }
    return {
      words: `Forecast for ${clock(time)} UTC`,
      parts: [status, part(`${time}Z`, `${clock(time)} UTC`, instant(context, time))],
    };
  },
};

const MOVEMENT: Rule = {
  find: new RegExp(`MOV\\s+(${COMPASS_CODE})(?:\\s+(\\d{1,3})(KT|KMH))?`),
  read: ([, point, speed, unit], { scope }) => {
    const [code, value] = [String(point), Number(speed)];
    const words = compassWords(code);
    const degrees = compassDegrees(code);
    const parts = [
      part(
        code,
        `Towards the ${words}, ${degrees}°`,
        scope.take(leafNumber('iwxxm:directionOfMotion', degrees)),
      ),
    ];
    if (!unit) {
      return { words: `Moving ${words}`, parts };
    }
    const [short] = SPEED_UNITS[unit]!;
    parts.push(
      part(
        `${speed}${unit}`,
        `${value} ${short}`,
        scope.take(leafNumber('iwxxm:speedOfMotion', value)),
      ),
    );
    return { words: `Moving ${words} at ${value} ${short}`, parts };
  },
};

const STATIONARY: Rule = {
  find: /STNR/,
  read: (_match, { scope }) => ({
    words: 'Not moving',
    parts: [
      part('STNR', 'Stationary', scope.take(leafNumber('iwxxm:speedOfMotion', 0))),
    ],
  }),
};

const STRENGTH: Rule = {
  find: /NC|INTSF|WKN/,
  read: ([text], { scope }) => {
    const [words, meaning, code] = STRENGTH_CHANGES[String(text)]!;
    return {
      words,
      parts: [
        part(
          String(text),
          meaning,
          scope.take(new RegExp(`intensityChange="${code}"`)),
        ),
      ],
    };
  },
};

const NO_ASH: Rule = {
  find: /NO\s+VA\s+EXP/,
  read: (_match, { scope }) => ({
    words: 'No ash expected',
    parts: [
      part(
        'NO VA EXP',
        'No volcanic ash expected',
        scope.take(/<iwxxm:geometry nilReason="[^"]*"\/>/),
      ),
    ],
  }),
};

const CANCEL: Rule = {
  find: /CNL\s+(SIGMET|AIRMET)\s+([A-Z]?\d{1,3})\s+(\d{2})(\d{4})\/(\d{2})(\d{4})/,
  read: (match, { file }) => {
    const [type, number, day, time, endDay, endTime] = match.slice(1, 7) as [
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    const period = file.block('iwxxm:cancelledReportValidPeriod');
    return {
      words: `Cancels ${type} ${number}`,
      parts: [
        part(
          number,
          'Number of the cancelled report',
          file.take(leaf('iwxxm:cancelledReportSequenceNumber', number)),
        ),
        part(
          `${day}${time}`,
          `It was valid from the ${dayClock(day, time)}`,
          timeSlice(period, 'gml:beginPosition', day, time),
        ),
        part(
          `${endDay}${endTime}`,
          `It was valid to the ${dayClock(endDay, endTime)}`,
          timeSlice(period, 'gml:endPosition', endDay, endTime),
        ),
      ],
    };
  },
};

/** SIGMET and AIRMET rules. */
export const HAZARD_RULES: Rule[] = [
  ...COMMON_RULES,
  TITLE,
  VALIDITY,
  WATCH_OFFICE,
  CANCEL,
  CYCLONE,
  ASH,
  HAZARD,
  SURFACE_WIND,
  SURFACE_VISIBILITY,
  LOW_CLOUD,
  oneHazard(/MT\s+OBSC/, 'Mountains hidden', 'MT_OBSC'),
  oneHazard(/RDOACT\s+CLD/, 'Radioactive cloud', 'RDOACT_CLD'),
  REGION,
  OBSERVED,
  FORECAST,
  ...AREA_RULES,
  ...HEIGHT_RULES,
  MOVEMENT,
  STATIONARY,
  STRENGTH,
  NO_ASH,
];
