/**
 * Breakdown of a converted report, made in the browser from the report and
 * its own IWXXM file.
 * [Corpus: fr FR-108] [Corpus: ui-style §Breakdown]
 */
import type { WorkReport } from '@/models/workReport';
import { advisoryGroups } from './advisory';
import { AERODROME_RULES } from './aerodrome';
import { extraGroups } from './extras';
import { HAZARD_RULES } from './hazard';
import { newContext, segment } from './segment';
import type { Breakdown } from './types';

const HAZARDS = new Set(['SIGMET', 'AIRMET']);
const ADVISORIES = new Set(['VAA', 'TCA', 'SWXA', 'VONA']);

/** Block with the first weather groups of a report type. */
const FIRST_BLOCK: Record<string, string> = {
  METAR: 'iwxxm:observation',
  SPECI: 'iwxxm:observation',
  TAF: 'iwxxm:baseForecast',
};

/**
 * Whether each group of a report type is one labelled line.
 * @example
 * // isAdvisory('VAA'); // true
 */
export const isAdvisory = (product: string) => ADVISORIES.has(product);

/**
 * TAC groups of a report with their parts, and the rest of the file.
 * @param report - Report with its IWXXM file, if it has one
 * @example
 * // breakdown(report).groups[0].parts;
 */
export function breakdown(
  report: Pick<WorkReport, 'tac' | 'product' | 'xml' | 'groups'>,
): Breakdown {
  const { tac, product, groups: decoded } = report;
  const xml = report.xml ?? '';
  const context = newContext(xml, FIRST_BLOCK[product]);
  const extras = xml ? extraGroups(xml, product) : [];
  if (isAdvisory(product)) {
    const groups = advisoryGroups(tac, product, decoded, context);
    return { layout: 'lines', groups, extras };
  }
  const isHazard = HAZARDS.has(product);
  const rules = isHazard ? HAZARD_RULES : AERODROME_RULES;
  return {
    layout: isHazard ? 'wide-cells' : 'cells',
    groups: segment(tac, rules, decoded, context),
    extras,
  };
}
