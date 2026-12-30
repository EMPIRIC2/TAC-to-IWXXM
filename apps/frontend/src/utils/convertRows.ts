/**
 * State of each report of the text: what the last run made of it, and what a
 * new run has to do.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085] [Corpus: fr FR-111]
 */
import type { WorkReport } from '@/models/workReport';
import { listReports } from './reportList';
import type { TacProduct } from './tacProduct';
import type { WorkState } from './workStore';

/**
 * State of one report.
 * @example
 * // const state: RowState = 'waiting';
 */
export type RowState =
  | 'converted'
  | 'failed'
  | 'changed'
  | 'working'
  | 'waiting'
  | 'idle';

/**
 * One report of the text with its result.
 * @example
 * // const row: ReportRow = { index: 0, text: 'METAR TTPP=', type: 'METAR', state: 'idle', report: null };
 */
export interface ReportRow {
  index: number;
  /** Report as typed, without space around it. */
  text: string;
  type: TacProduct;
  state: RowState;
  /** Result that belongs to this text; also the old one of a changed text. */
  report: WorkReport | null;
}

/**
 * Reports that a run has still to do; the first one is in progress.
 * @example
 * // const left: RunLeft = [1, 2];
 */
export type RunLeft = readonly number[];

/** Report of a run: its text, and its place when the run started. */
interface RunItem {
  index: number;
  tac: string;
}

/**
 * Places that the reports of a run have in the text now; a report whose text
 * is gone has none.
 * @param work - Text and chosen type
 * @param items - Reports of the run
 * @example
 * // placesNow(getWorkState(), jobs); // [1, 2]
 */
export function placesNow(
  work: Pick<WorkState, 'draft' | 'options'>,
  items: readonly RunItem[],
): RunLeft {
  const texts = listReports(work.draft, work.options.product).map((slice) =>
    slice.text.trim(),
  );
  const used = new Set<number>();
  return items.flatMap(({ index, tac }) => {
    const isFree = (place: number) => texts[place] === tac && !used.has(place);
    const place = isFree(index) ? index : texts.findIndex((_, at) => isFree(at));
    used.add(place);
    return place < 0 ? [] : [place];
  });
}

/** Whether the choice to keep remarks changes what this report gives. */
function hasRemarks(text: string, type: TacProduct): boolean {
  return (type === 'METAR' || type === 'SPECI') && /\bRMK\b/i.test(text);
}

/** State while no run works on the report. */
function restingState(
  row: Pick<ReportRow, 'text' | 'type' | 'report'>,
  keepRemarks: boolean,
): RowState {
  const { text, type, report } = row;
  if (!report) {
    return 'idle';
  }
  const isSame =
    report.tac === text &&
    (!hasRemarks(text, type) || report.keepRemarks === keepRemarks);
  return isSame ? report.outcome : 'changed';
}

/** Results of uploaded IWXXM files: they have no report text. */
function uploadRows(results: readonly (WorkReport | null)[]): ReportRow[] {
  return results.flatMap((report, index) =>
    report?.tac === ''
      ? [
          {
            index,
            text: '',
            type: report.product as TacProduct,
            state: 'converted' as const,
            report,
          },
        ]
      : [],
  );
}

/**
 * Rows of the result panel, in the order of the text.
 * @param work - Text, chosen type and results
 * @param keepRemarks - Whether remarks are kept in the file
 * @param left - Reports of a run that is going on
 * @example
 * // reportRows(getWorkState(), true, [])[0]?.state; // 'converted'
 */
export function reportRows(
  work: Pick<WorkState, 'draft' | 'options' | 'reports' | 'runIds'>,
  keepRemarks: boolean,
  left: RunLeft,
): ReportRow[] {
  const results = work.runIds.map(
    (id) => work.reports.find((report) => report.id === id) ?? null,
  );
  if (work.draft.trim() === '') {
    return uploadRows(results);
  }
  const slices = listReports(work.draft, work.options.product);
  const texts = slices.map((slice) => slice.text.trim());
  // A report keeps its result when it moves, so the place says only the rest.
  const resultFor = (text: string, index: number) => {
    const own = results[index] ?? null;
    if (own?.tac === text) {
      return own;
    }
    const isElsewhere = own !== null && texts.includes(own.tac);
    return results.find((one) => one?.tac === text) ?? (isElsewhere ? null : own);
  };
  return slices.map(({ type }, index) => {
    const text = texts[index] as string;
    const row = { index, text, type, report: resultFor(text, index) };
    if (left.includes(index)) {
      return { ...row, state: left[0] === index ? 'working' : 'waiting' };
    }
    return { ...row, state: restingState(row, keepRemarks) };
  });
}

/**
 * Result ids in the order that the reports have now.
 * @param work - Text, chosen type and results
 * @example
 * // idsNow(getWorkState()); // ['r1', null]
 */
export function idsNow(work: Parameters<typeof reportRows>[0]): (string | null)[] {
  return reportRows(work, true, []).map(({ report }) => report?.id ?? null);
}

/**
 * Reports that a run has to convert.
 * @example
 * // rowsToDo(rows).length;
 */
export function rowsToDo(rows: readonly ReportRow[]): ReportRow[] {
  return rows.filter((row) => row.text !== '' && row.state !== 'converted');
}

/**
 * Results of the reports that are converted, each once.
 * @example
 * // convertedOf(rows).map((report) => report.id);
 */
export function convertedOf(rows: readonly ReportRow[]): WorkReport[] {
  const reports = rows.flatMap((row) =>
    row.state === 'converted' && row.report ? [row.report] : [],
  );
  return [...new Set(reports)];
}
