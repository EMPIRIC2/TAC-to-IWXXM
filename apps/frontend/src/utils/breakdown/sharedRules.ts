/**
 * Rules that several report types use: bulletin heading, end of report, times.
 * [Corpus: fr FR-108]
 */
import type { BreakdownPart, Found, XmlSlice } from './types';
import type { Rule } from './segment';
import type { XmlRegion } from './xmlRegion';
import { part } from './xmlRegion';
import { clock, ordinal } from './terms';

/** Notes under a group. */
export const NOTES = {
  date: 'TAC gives only the day. The converter adds the month and year.',
  station: 'One four-letter code becomes a full airport record.',
  farVisibility: '9999 is a code, not a distance. IWXXM writes 10000 with ABOVE.',
  weather: 'IWXXM links to the WMO code list instead of repeating the text.',
  cloudBase: 'TAC counts in hundreds of feet. IWXXM writes the full number.',
  empty: 'Written as an empty element with a reason.',
  end: 'Punctuation. Nothing is written to IWXXM.',
  change: 'Each change group becomes its own changeForecast block.',
  pressure: 'IWXXM writes the pressure in hectopascals.',
  miles: 'IWXXM writes the distance in metres.',
  noIssueTime:
    'No separate issue time in this TAC, so IWXXM uses the start of validity.',
  twoWords: 'Two words become one entry in the WMO code list.',
  area: 'Degrees and minutes become decimal degrees. South and west are negative.',
  position: 'Degrees and minutes become decimal degrees.',
  closedArea: 'IWXXM repeats the first corner to close the area.',
  eruption: 'One line splits in two: the time moves into the volcano record.',
} as const;

/**
 * Next time value of this day and time: `24`, `1200`.
 * @example
 * // timeSlice(region, 'gml:timePosition', '24', '1200');
 */
export function timeSlice(
  region: XmlRegion,
  element: string,
  day: string,
  hhmm: string,
): XmlSlice | null {
  return region.take(
    new RegExp(`<${element}>\\d{4}-\\d\\d-${day}T${clock(hhmm)}:00Z</${element}>`),
  );
}

/**
 * Day, time and Z parts of a `241200Z` group.
 * @example
 * // dayTimeParts(region, '24', '1200').length; // 3
 */
export function dayTimeParts(
  region: XmlRegion,
  day: string,
  hhmm: string,
): BreakdownPart[] {
  const time = clock(hhmm);
  return [
    part(day, 'Day of month', region.take(new RegExp(`>(\\d{4}-\\d\\d-${day})T`))),
    part(hhmm, 'Time', region.take(new RegExp(`T(${time}:00)Z`))),
    part('Z', 'UTC', region.take(/:00(Z)</)),
  ];
}

/**
 * `24th 12:00` or, with `comma`, `24th, 12:00`.
 * @example
 * // dayClock('24', '1200'); // '24th, 12:00'
 */
export const dayClock = (day: string, hhmm: string) =>
  `${ordinal(day)}, ${clock(hhmm)}`;

const HEADING: Rule = {
  find: /([A-Z]{4}\d{2})\s+([A-Z]{4})\s+(\d{2})(\d{4})(?:\s+[A-Z]{3}(?=\s))?/,
  read: ([, type, centre, day, time], context) => {
    if (context.seen.size > 0) {
      return null;
    }
    context.seen.add('heading');
    return {
      words: 'Bulletin heading',
      parts: [
        part(String(type), 'Bulletin type and area', null),
        part(String(centre), 'Sending centre', null),
        part(
          `${day}${time}`,
          `Sent on the ${dayClock(String(day), String(time))} UTC`,
          null,
        ),
      ],
    };
  },
};

const END: Rule = {
  find: /=/,
  read: (): Found => ({
    words: 'End of report',
    note: NOTES.end,
    parts: [part('=', 'Marks the end of the report', null)],
    level: 0,
  }),
};

/** Rules that every report type starts with. */
export const COMMON_RULES: Rule[] = [HEADING, END];
