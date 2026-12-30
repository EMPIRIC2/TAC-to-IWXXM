/**
 * Reports for the Breakdown tests: files recorded from the local converter
 * (src/test/fixtures/breakdown) and what the design canvas shows for them.
 * [Corpus: tests TC-UFB-030]
 */
import type { WorkReport } from '@/models/workReport';
import type { Breakdown, BreakdownPart } from '@/utils/breakdown/types';
import { breakdown } from '@/utils/breakdown/breakdown';
import { mergeGroups, withResiduals } from '@/utils/convertFlow';
import design from './fixtures/breakdown/design.json';
import designTable from './fixtures/breakdown/designTable.json';
import lessCommon from './fixtures/breakdown/lessCommon.json';
import reports from './fixtures/breakdown/reports.json';
import { sampleReport } from './workSamples';

const RECORDED = { ...reports, ...lessCommon };

/**
 * Name of one recorded report.
 * @example
 * const name = 'metar';
 */
export type RecordedName = keyof typeof RECORDED;

/** One example of each report type. */
export const EXAMPLE_NAMES = Object.keys(reports) as RecordedName[];

/** All recorded reports. */
export const RECORDED_NAMES = Object.keys(RECORDED) as RecordedName[];

/** Report types that the design canvas draws. */
export const DESIGN_NAMES = Object.keys(design) as (keyof typeof design)[];

/** What the design canvas shows per report type. */
export const DESIGN_BREAKDOWN = design;

/** Pieces of the file that the design's table shows, row by row. */
export const DESIGN_TABLE = designTable;

/**
 * A converted report as Convert stores it.
 * @example
 * // recordedReport('metar').xml;
 */
export function recordedReport(
  name: RecordedName,
  extra: Partial<WorkReport> = {},
): WorkReport {
  const { tac, product, xml, decode } = RECORDED[name];
  return sampleReport(name, {
    tac,
    product,
    xml,
    groups: withResiduals(mergeGroups(tac, decode.segments), decode.residuals),
    ...extra,
  });
}

/**
 * XML without ids and id links: they differ per file.
 * @example
 * // withoutIds('<a gml:id="x">'); // '<a>'
 */
export function withoutIds(xml: string): string {
  return xml
    .replace(/ gml:id="[^"]*"/g, '')
    .replace(/^gml:id="[^"]*"$/, 'gml:id')
    .replace(/xlink:href="#[^"]*"/, 'xlink:href="#"');
}

/**
 * IWXXM text of a part, or null.
 * @example
 * // excerptOf(report, part);
 */
export function excerptOf(report: WorkReport, part: BreakdownPart): string | null {
  return part.xmlStart === null || part.xmlEnd === null
    ? null
    : String(report.xml).slice(part.xmlStart, part.xmlEnd);
}

/**
 * Breakdown rows as `TAC | meaning | IWXXM`, for one group.
 * @example
 * // rowsOf(report, breakdown, '29/24');
 */
export function rowsOf(report: WorkReport, result: Breakdown, tac: string): string[] {
  const group = [...result.groups, ...result.extras].find((item) => item.tac === tac);
  return (group?.parts ?? []).map((part) =>
    [
      part.tac,
      part.meaning,
      part.same ? 'same' : (excerptOf(report, part) ?? 'not written'),
    ].join(' | '),
  );
}

/**
 * Rows of one recorded report's group: `TAC | meaning | IWXXM`.
 * @example
 * // recordedRows('metar', '29/24').length; // 2
 */
export function recordedRows(name: RecordedName, tac: string): string[] {
  const report = recordedReport(name);
  return rowsOf(report, breakdown(report), tac);
}

/**
 * Words of one recorded report's group.
 * @example
 * // recordedWords('metar', '29/24');
 */
export function recordedWords(name: RecordedName, tac: string): string | undefined {
  return breakdown(recordedReport(name)).groups.find((group) => group.tac === tac)
    ?.words;
}

/**
 * Groups of a TAC with no file, as `TAC => words`.
 * @example
 * // wordsFor('METAR', 'METAR TTPP 241200Z NIL='); // ['METAR => Routine airport weather report', …]
 */
export function wordsFor(
  product: string,
  tac: string,
  extra: Partial<WorkReport> = {},
): string[] {
  const report = sampleReport('typed', { product, tac, xml: null, ...extra });
  return breakdown(report).groups.map((group) => `${group.tac} => ${group.words}`);
}
