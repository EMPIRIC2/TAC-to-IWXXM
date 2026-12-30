/**
 * Table view of a breakdown: one row per group with every IWXXM piece it
 * wrote, and the same rows as CSV.
 * [Corpus: fr FR-108] [Corpus: ui-style §Breakdown]
 */
import type { WorkReport } from '@/models/workReport';
import { BREAKDOWN_COPY } from '../breakdownCopy';
import { sanitizeOutputFilename } from '../outputFilename';
import { csvCell } from '../stationHealthPageCsv';
import type { Breakdown, BreakdownGroup, XmlSlice } from './types';

/**
 * One table row.
 * @example
 * // const row = { group, excerpts: ['<iwxxm:qnh uom="hPa">1013</iwxxm:qnh>'], isExtra: false };
 */
export interface BreakdownRow {
  group: BreakdownGroup;
  /** Pieces of the file, in file order. Empty when nothing is written. */
  excerpts: string[];
  /** The row is a part of the file that is not in the TAC. */
  isExtra: boolean;
}

/** An element with text and no elements inside. */
const LEAF = /<([\w:]+)(?: [^<>]*)?>[^<]*<\/\1>/y;

/** The whole element of a slice, or its whole tag when it holds elements. */
function wholeElement(xml: string, slice: XmlSlice): XmlSlice {
  const start = xml.lastIndexOf('<', slice.start);
  LEAF.lastIndex = start;
  if (LEAF.test(xml) && LEAF.lastIndex >= slice.end) {
    return { start, end: LEAF.lastIndex };
  }
  return start === slice.start ? slice : { start, end: xml.indexOf('>', start) + 1 };
}

/** Pieces of the file that a group wrote. */
function excerptsOf(xml: string, group: BreakdownGroup, isExtra: boolean): string[] {
  const slices = group.parts.flatMap(({ xmlStart, xmlEnd }) =>
    xmlStart === null || xmlEnd === null ? [] : [{ start: xmlStart, end: xmlEnd }],
  );
  const whole = isExtra ? slices : slices.map((slice) => wholeElement(xml, slice));
  const byStart = new Map(whole.map((slice) => [slice.start, slice]));
  return Array.from(byStart.values())
    .sort((a, b) => a.start - b.start)
    .map((slice) => xml.slice(slice.start, slice.end));
}

/**
 * Rows of the table: the TAC groups, then the rest of the file.
 * @param report - Report with its IWXXM file
 * @param result - Breakdown of the report
 * @example
 * // breakdownRows(report, breakdown(report)).length;
 */
export function breakdownRows(
  report: Pick<WorkReport, 'xml'>,
  result: Breakdown,
): BreakdownRow[] {
  const xml = report.xml ?? '';
  const row = (isExtra: boolean) => (group: BreakdownGroup) => ({
    group,
    excerpts: excerptsOf(xml, group, isExtra),
    isExtra,
  });
  return [...result.groups.map(row(false)), ...result.extras.map(row(true))];
}

/**
 * CSV of the table with the columns TAC, Decoded and IWXXM. A cell that a
 * spreadsheet could run as a formula gets a leading quote.
 * @param rows - Table rows
 * @example
 * // breakdownCsv(breakdownRows(report, result));
 */
export function breakdownCsv(rows: BreakdownRow[]): string {
  const { tac, decoded, iwxxm, notWritten } = BREAKDOWN_COPY;
  const lines = [
    [tac, decoded, iwxxm],
    ...rows.map(({ group, excerpts }) => [
      group.tac,
      group.words,
      excerpts.join('\n') || notWritten,
    ]),
  ].map((cells) => cells.map(csvCell).join(','));
  // The mark tells Excel that the text is UTF-8.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * File name of the CSV.
 * @example
 * // csvFileName({ outputName: 'METARTTPP' }); // 'METARTTPP-breakdown.csv'
 */
export const csvFileName = (report: Pick<WorkReport, 'outputName'>) =>
  `${sanitizeOutputFilename(report.outputName)}-breakdown.csv`;
