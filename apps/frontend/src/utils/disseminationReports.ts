/**
 * Turn the operator's work sessions (History) into the report rows of the
 * Dissemination page, and describe a set of chosen reports.
 * [Corpus: fr FR-090..FR-097] [Corpus: dissemination-posture §Key Findings 6]
 */

import type { WorkSession } from '@metar/shared';

import type { DissemFormat, DissemProduct, DissemReport } from './disseminationApi';
import { DC } from './disseminationPageCopy';

/**
 * One report row that the operator can choose.
 * @example
 * const _ = true;
 */
export interface PickReport {
  /** Row id. */
  id: string;
  /** Product. */
  product: DissemProduct;
  /** Report text. */
  tac: string;
  /** Whether conversion and validation passed. */
  passed: boolean;
}

const PRODUCTS: readonly DissemProduct[] = ['METAR', 'SPECI', 'TAF'];

const FORMAT_LABEL: Record<DissemFormat, string> = {
  tac: DC.formatTac,
  iwxxm: DC.formatIwxxm,
  both: DC.formatBoth,
};

/**
 * Narrow a word to a bulletin product.
 *
 * @param word - Candidate
 * @returns Product, or null
 * @example
 * const _ = true;
 */
function asProduct(word: string): DissemProduct | null {
  const upper = word.toUpperCase();
  return (PRODUCTS as readonly string[]).includes(upper)
    ? (upper as DissemProduct)
    : null;
}

/**
 * Product of a report: its first word, else the session product.
 *
 * @param tac - Report text
 * @param fallback - Session product
 * @returns Product, or null for products that have no bulletin here
 * @example
 * const _ = true;
 */
export function reportProduct(tac: string, fallback: string): DissemProduct | null {
  const first = tac.trim().split(/\s+/)[0] as string;
  return asProduct(first) ?? asProduct(fallback);
}

/**
 * Whether one converted result passed.
 *
 * @param session - Work session
 * @param result - Converted result
 * @returns True when it has IWXXM and did not fail
 * @example
 * const _ = true;
 */
function resultPassed(session: WorkSession, result: Record<string, unknown>): boolean {
  if (result.ok === false || session.status === 'failed') {
    return false;
  }
  return Boolean(result.iwxxm_xml || result.xml || result.content);
}

/**
 * Report rows from work sessions, newest session first, without repeats.
 *
 * @param sessions - Work sessions
 * @returns Rows
 * @example
 * const _ = true;
 */
export function reportsFromSessions(sessions: readonly WorkSession[]): PickReport[] {
  const seen = new Set<string>();
  const rows: PickReport[] = [];
  for (const session of sessions) {
    session.converted_results.forEach((result, index) => {
      const tac = String(result.tac_input ?? '').trim();
      const product = reportProduct(tac, session.product);
      if (!tac || !product || seen.has(tac)) {
        return;
      }
      seen.add(tac);
      rows.push({
        id: `${session.id}:${index}`,
        product,
        tac,
        passed: resultPassed(session, result),
      });
    });
  }
  return rows;
}

/**
 * Station of a report.
 *
 * @param tac - Report text
 * @returns ICAO, or null
 * @example
 * const _ = true;
 */
export function reportStation(tac: string): string | null {
  const match =
    /^\s*(?:(?:METAR|SPECI|TAF)\s+)?(?:(?:COR|AMD)\s+)*([A-Z][A-Z0-9]{3})\b/.exec(
      tac.toUpperCase(),
    );
  return match ? (match[1] as string) : null;
}

/**
 * Report text as it goes in a bulletin, with the product word first.
 *
 * @param report - Report
 * @returns Line
 * @example
 * const _ = true;
 */
export function bulletinLine(report: DissemReport): string {
  const tac = report.tac.trim();
  return asProduct(tac.split(/\s+/)[0] as string) ? tac : `${report.product} ${tac}`;
}

/**
 * Count of reports by product, such as `1 METAR, 1 TAF`.
 *
 * @param reports - Reports
 * @returns Counts
 * @example
 * const _ = true;
 */
export function productCounts(reports: readonly DissemReport[]): string {
  return PRODUCTS.map(
    (product) =>
      [product, reports.filter((r) => r.product === product).length] as const,
  )
    .filter(([, count]) => count > 0)
    .map(([product, count]) => `${count} ${product}`)
    .join(', ');
}

/**
 * Summary of step 1, such as `1 METAR · TAC`, or `No report chosen`.
 *
 * @param reports - Chosen reports
 * @param format - Format
 * @returns Summary
 * @example
 * const _ = true;
 */
export function pickSummary(
  reports: readonly DissemReport[],
  format: DissemFormat,
): string {
  return reports.length === 0
    ? DC.noReportChosen
    : `${productCounts(reports)} · ${FORMAT_LABEL[format]}`;
}

/**
 * Short format name for the confirm dialog.
 *
 * @param format - Format
 * @returns Name
 * @example
 * const _ = true;
 */
export function formatLabel(format: DissemFormat): string {
  return FORMAT_LABEL[format];
}
