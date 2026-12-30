/**
 * Fields of a SIGMET or AIRMET that depend on its hazard.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import choices from '@/data/fieldChoices.json';
import type { HazardReportType } from './types';

const EXTRAS: Record<string, readonly string[]> = {
  'VA CLD': ['volcano', 'vpsn'],
  TC: ['cname', 'cpsn', 'extent'],
  'SFC WIND': ['hwind'],
  'SFC VIS': ['hvis', 'cause'],
  'BKN CLD': ['base'],
  'OVC CLD': ['base'],
};

/** Fields in the order of a report. */
export const HAZARD_ORDER: readonly string[] = [
  'unit',
  'type',
  'seq',
  'sval',
  'mwo',
  'fir',
  'volcano',
  'vpsn',
  'phen',
  'cname',
  'cpsn',
  'CB',
  'hwind',
  'hvis',
  'cause',
  'base',
  'stat',
  'at',
  'extent',
  'area',
  'lev',
  'mov',
  'chg',
];

/**
 * Official hazards of a report type.
 * @example
 * // hazardChoices('AIRMET').length; // 18
 */
export function hazardChoices(type: HazardReportType) {
  return type === 'SIGMET' ? choices.sigmetHazard : choices.airmetHazard;
}

/**
 * Fields that belong to one hazard.
 * @example
 * // extrasOf('SFC VIS'); // ['hvis', 'cause']
 */
export function extrasOf(hazard: string): readonly string[] {
  return EXTRAS[hazard] ?? [];
}

/**
 * Groups that another hazard does not have, also the fixed word `CB`.
 * @example
 * // foreignTo('SEV TURB').includes('volcano'); // true
 */
export function foreignTo(hazard: string): string[] {
  const own = extrasOf(hazard);
  const all = [...new Set(Object.values(EXTRAS).flat()), 'CB'];
  return all.filter((id) => !own.includes(id) && !(id === 'CB' && hazard === 'TC'));
}
