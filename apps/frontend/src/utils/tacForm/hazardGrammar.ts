/**
 * How a SIGMET or AIRMET is read and written.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { HAZARD_ORDER } from './hazard';
import { readHazard } from './hazardReader';
import type { HazardReportType, ReportGrammar } from './types';

const AROUND: Record<string, [string, string] | undefined> = {
  sval: [' VALID ', ''],
  mwo: [' ', '-'],
  fir: ['\n', ''],
  volcano: [' VA ERUPTION ', ''],
  vpsn: [' PSN ', ''],
  cpsn: [' PSN ', ''],
  cause: [' (', ')'],
  at: [' AT ', ''],
  area: [' WI ', ''],
  mov: [' MOV ', ''],
};
/** Fields without spaces, and the signs that stand around their value. */
const SINGLE: Record<string, RegExp | undefined> = {
  unit: /\s/g,
  seq: /\s/g,
  sval: /\s/g,
  mwo: /[\s-]/g,
  at: /\s/g,
  hwind: /\s/g,
  hvis: /[\s()]/g,
  cause: /[\s()]/g,
  base: /\s/g,
};

/**
 * Grammar of a SIGMET or AIRMET.
 * @param type - Report type
 * @example
 * // hazardGrammar('AIRMET').title; // 'AIRMET'
 */
export function hazardGrammar(type: HazardReportType): ReportGrammar {
  return {
    title: type,
    read: (tac, pins) => readHazard(type, tac, pins),
    rank: (id) => HAZARD_ORDER.indexOf(id),
    // `N OF N2635` stands in the place of the area.
    otherRank: (text) =>
      /^(?:FCST|CNL)\b/.test(text) ? Infinity : HAZARD_ORDER.indexOf('area'),
    around: (_form, id, value) =>
      id === 'mov' && value === 'STNR' ? [' ', ''] : (AROUND[id] ?? [' ', '']),
    clean: (id, value) => {
      const text = value
        .toUpperCase()
        .replace(/[\s=]+/g, ' ')
        .trimStart();
      return SINGLE[id] ? text.replace(SINGLE[id], '') : text;
    },
  };
}
