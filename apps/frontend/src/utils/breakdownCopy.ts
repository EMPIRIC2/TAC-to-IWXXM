/**
 * Words of the Breakdown page.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Fixed words. */
export const BREAKDOWN_COPY = {
  title: 'Breakdown',
  back: 'Results',
  report: 'Report',
  view: 'View',
  groups: 'Groups',
  table: 'Table',
  chosenGroup: 'Chosen group',
  previousGroup: 'Previous group',
  nextGroup: 'Next group',
  notInTac: 'Not in the TAC:',
  notInTacGroup: 'Parts of the file that are not in the TAC',
  notWritten: 'Not written to IWXXM',
  sameCode: 'In the same code',
  print: 'Print',
  downloadCsv: 'Download CSV',
  tac: 'TAC',
  decoded: 'Decoded',
  iwxxm: 'IWXXM',
  emptyTitle: 'No report',
  emptyBody: 'Convert a report to see each TAC group, what it means and its IWXXM.',
  rowAnswer: 'Each TAC group, what it means and its IWXXM.',
} as const;

/**
 * Place of the chosen group: `3 of 12`.
 * @example
 * // groupCount(3, 12);
 */
export function groupCount(index: number, total: number): string {
  return `${index} of ${total}`;
}

/** Copy catalog entries of the page. */
export const BREAKDOWN_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  ...Object.entries(BREAKDOWN_COPY).map(([key, text]) => ({
    id: `breakdown.${key}`,
    text,
  })),
  { id: 'breakdown.group-count', text: groupCount(3, 12) },
];
