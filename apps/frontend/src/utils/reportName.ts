/**
 * Short name of a report for its tab and its row: the station, unit, volcano
 * or cyclone, then the type and the time.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { parseTac } from './tacForm/parse';
import type { FormReportType } from './tacForm/types';
import { fieldOf } from './tacForm/types';

/**
 * Name and time of a report; each is empty when the report has none.
 * @example
 * // const name: ReportName = { place: 'TTPP', time: '12:00' };
 */
export interface ReportName {
  place: string;
  time: string;
}

const PLACES = ['station', 'unit', 'VOLCANO', 'TC', 'SWXC'];
const TIMES = ['time', 'sval', 'DTG'];

/**
 * Name of a report.
 * @param type - Report type
 * @param text - Report text
 * @example
 * // reportName('METAR', 'METAR TTPP 241200Z='); // { place: 'TTPP', time: '12:00' }
 */
export function reportName(type: FormReportType, text: string): ReportName {
  const form = parseTac(type, text);
  const first = (ids: string[]) =>
    ids.map((id) => fieldOf(form, id)?.text).find(Boolean) ?? '';
  const time = /(\d\d)(\d\d)(?:Z|\/|$)/.exec(first(TIMES).replace(/^\d{8}\//, ''));
  return {
    place: first(PLACES).replace(/\s+[\d-]+$/, ''),
    time: time ? `${time[1]}:${time[2]}` : '',
  };
}
