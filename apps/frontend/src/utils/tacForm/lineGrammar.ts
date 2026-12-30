/**
 * How a METAR, SPECI or TAF is read and written.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { readLine } from './lineReader';
import type { LineReportType, ReportGrammar, TacForm } from './types';
import { fieldOf, pathOf } from './types';

const HEADING = ['type', 'COR', 'AMD', 'station', 'time', 'AUTO', 'NIL', 'valid'];
const BODY = [
  'kind',
  'period',
  'wind',
  'vis',
  'rvr',
  'wx',
  'cloud',
  'temp',
  'qnh',
  'recent',
  'shear',
  'trend',
  'rmk',
];
/** Fields whose value has spaces; in the others a space ends the group. */
const PHRASES = new Set(['wind', 'vis', 'recent', 'shear', 'trend', 'rmk']);

/** Place of a field in the order of a report. */
function rankOf(id: string): number {
  const { row, name, index } = pathOf(id);
  const heading = HEADING.indexOf(name);
  const place = heading >= 0 ? heading : 10 + BODY.indexOf(name) * 10 + (index ?? 0);
  return ((row ?? -1) + 1) * 1000 + place;
}

/** Capital letters, and no white space that the field cannot hold. */
function cleanValue(id: string, value: string): string {
  const text = value
    .toUpperCase()
    .replace(/[\s=]+/g, ' ')
    .trimStart();
  return PHRASES.has(pathOf(id).name) ? text : text.replaceAll(' ', '');
}

/** Text that stands before a new value: a space, and the word of the group. */
function leadOf(form: TacForm, id: string): string {
  const { row, name } = pathOf(id);
  if (name === 'rmk') {
    return ' RMK ';
  }
  const kind = name === 'period' ? fieldOf(form, `${row}.kind`)?.text : '';
  return kind === 'FM' ? '' : ' ';
}

/**
 * Grammar of a report with one line of groups.
 * @param type - Report type
 * @example
 * // lineGrammar('TAF').title; // 'TAF'
 */
export function lineGrammar(type: LineReportType): ReportGrammar {
  return {
    title: type,
    read: (tac, pins) => readLine(type, tac, pins),
    rank: rankOf,
    around: (form, id) => [leadOf(form, id), ''],
    clean: cleanValue,
  };
}
