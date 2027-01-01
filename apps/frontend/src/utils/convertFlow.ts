/**
 * The Convert flow of one report in three steps (Decode, TAC syntax, Convert)
 * and the separate Validate step (XSD, Schematron). Each step is one API call,
 * so Stop ends the call that is going on.
 * [Corpus: fr FR-085 FR-086] [Corpus: api §convert §decode-tac §lint-tac §validate]
 */
import type { components } from '@/generated/openapi';
import type {
  DecodedGroup,
  StopPoint,
  WorkNote,
  WorkReport,
} from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { oneLine } from './reportList';
import type { TacProduct } from './tacProduct';
import { WORK_TIMEOUTS, WorkApiError, postJson } from './workApi';
import { WORK_COPY } from './workPagesCopy';

type Schemas = components['schemas'];
type DecodeWire = Schemas['DecodeResponse'];
type LintWire = Schemas['LintResponse'];
type ConvertWire = Schemas['ConvertResponse'];
type IssueWire = Schemas['Issue'];
type StopWire = Schemas['ConvertStopPoint'];

/** Largest report the page sends. */
export const MAX_TAC_CHARS = 100_000;

/** Item with an optional character span. */
interface Spanned {
  start?: number | null;
  end?: number | null;
}
/** Moves the span of an item from API offsets to page offsets. */
type SpanMapper = <T extends Spanned>(item: T) => T;

/**
 * Apply an offset change to an item that has a span; others stay as they are.
 */
function mapSpan(
  move: (start: number, end: number) => { start: number; end: number },
): SpanMapper {
  return (item) =>
    typeof item.start === 'number' && typeof item.end === 'number'
      ? { ...item, ...move(item.start, item.end) }
      : item;
}

/**
 * Map character offsets from the API back to the report text. The API counts
 * code points where the page counts UTF-16 units, so an emoji is one character
 * there and two here (ADV-FE-05).
 * @param tac - Report text as sent
 * @example
 * // spanMapper('😀 A')({ start: 2, end: 3 }); // { start: 3, end: 4 }
 */
export function spanMapper(tac: string): SpanMapper {
  const before = unitsBefore(tac, /^/);
  return mapSpan((start, end) => ({ start: before(start), end: before(end) }));
}

/** Count the UTF-16 units of matching characters before a code point offset. */
function unitsBefore(text: string, matching: RegExp): (offset: number) => number {
  const counts: number[] = [];
  let count = 0;
  for (const char of text) {
    counts.push(count);
    count += matching.test(char) ? char.length : 0;
  }
  return (offset) => counts[offset] ?? count;
}

/**
 * One span mapper per report of a convert answer. The API trims each report
 * and joins its lines with one space, so the reports are found in the page
 * text, and their offsets counted, without white space.
 * @param page - Text as sent
 * @param reports - Report texts of the answer, in order
 * @example
 * // reportSpanMappers('TAF A\n  B=', ['TAF A B='])[0]({ start: 6, end: 7 }); // { start: 8, end: 9 }
 */
export function reportSpanMappers(page: string, reports: string[]): SpanMapper[] {
  const ink = (text: string) => text.replace(/\s/g, '');
  const pageInk = ink(page);
  // Page index of each character that is not white space.
  const at = Array.from(page.matchAll(/\S/g), (match) => match.index);
  let next = 0;
  return reports.map((report) => {
    const base = Math.max(next, pageInk.indexOf(ink(report), next));
    next = base + ink(report).length;
    const before = unitsBefore(report, /\S/);
    return mapSpan((start, end) => ({
      start: at[base + before(start)] ?? page.length,
      end: (at[base + before(end) - 1] ?? page.length - 1) + 1,
    }));
  });
}

/**
 * Lint findings, then the findings only Convert has, once each.
 * @param lint - Findings of the TAC syntax step
 * @param converted - Findings of the convert answer
 * @example
 * // toNotes([], []);
 */
export function toNotes(lint: IssueWire[], converted: IssueWire[]): WorkNote[] {
  const keyOf = (issue: IssueWire) => `${issue.code}|${issue.message}`;
  const seen = new Set(lint.map(keyOf));
  const extra = converted.filter((issue) => {
    const known = issue.step === 'lint' || seen.has(keyOf(issue));
    seen.add(keyOf(issue));
    return !known;
  });
  return [...lint, ...extra].map((issue) => ({
    code: issue.code,
    message: issue.message,
    level: issue.severity,
    ...(typeof issue.start === 'number' && typeof issue.end === 'number'
      ? { start: issue.start, end: issue.end }
      : {}),
  }));
}

/**
 * Decoded segments as groups; neighbours that write the same IWXXM element join.
 * @param tac - Report text
 * @param segments - Decode segments
 * @example
 * // mergeGroups('METAR', []);
 */
export function mergeGroups(
  tac: string,
  segments: Schemas['DecodeSegment'][],
): DecodedGroup[] {
  const groups: DecodedGroup[] = [];
  for (const seg of segments) {
    if (seg.code === '=') {
      continue;
    }
    const element = seg.iwxxm_element ?? null;
    const last = groups.at(-1);
    if (last && element !== null && last.element === element) {
      last.end = seg.end;
      last.tac = tac.slice(last.start, seg.end);
      if (!last.words.includes(seg.explanation)) {
        last.words = `${last.words}; ${seg.explanation}`;
      }
      continue;
    }
    groups.push({
      id: groups.length + 1,
      start: seg.start,
      end: seg.end,
      tac: seg.code,
      words: seg.explanation,
      element,
      fragment: seg.iwxxm_fragment ?? null,
    });
  }
  return groups;
}

/**
 * Add groups the decoder could not read, in report order.
 * @param groups - Decoded groups
 * @param residuals - Undecoded spans
 * @example
 * // withResiduals([], [{ start: 0, end: 3, text: 'XYZ' }]);
 */
export function withResiduals(
  groups: DecodedGroup[],
  residuals: Schemas['DecodeResidual'][],
): DecodedGroup[] {
  const extra = residuals
    .filter((residual) => residual.text.trim())
    .map((residual) => ({
      id: 0,
      start: residual.start,
      end: residual.end,
      tac: residual.text.trim(),
      words: WORK_COPY.notDecoded,
      element: null,
      fragment: null,
      undecoded: true,
    }));
  return [...groups, ...extra]
    .sort((a, b) => a.start - b.start)
    .map((group, index) => ({ ...group, id: index + 1 }));
}

/**
 * API stop point in page form.
 * @example
 * // toStop(null); // null
 */
export function toStop(wire: StopWire | null | undefined): StopPoint | null {
  if (!wire) {
    return null;
  }
  return {
    code: wire.code ?? null,
    message: wire.message,
    groupIndex: wire.group_index,
    groupCount: wire.group_count,
    groupRole: wire.group_role,
    token: wire.token,
    start: wire.start,
    end: wire.end,
    fixHint: wire.fix_hint,
    uncheckedGroups: wire.unchecked_groups,
  };
}

/**
 * One report to convert.
 * @example
 * // const job: ConvertJob = { tac: 'METAR TTPP=', product: 'METAR', keepRemarks: true };
 */
export interface ConvertJob {
  tac: string;
  product: TacProduct;
  /** Write the remarks in the file as a comment. */
  keepRemarks: boolean;
}

/**
 * Call-site options for one convert.
 * @example
 * const call = { token: 'jwt' };
 */
export interface ConvertCall {
  signal?: AbortSignal;
  token?: string;
}

/**
 * Report fields a convert fills in.
 * @example
 * const fields = { outcome: 'converted', notes: [], groups: [], product: 'METAR' };
 */
export type ConvertedFields = Pick<
  WorkReport,
  'outcome' | 'xml' | 'complete' | 'notes' | 'groups' | 'stop' | 'failure' | 'product'
>;

/**
 * Run Decode, TAC syntax and Convert for one report.
 * @param job - Report, its type, and whether to keep the remarks
 * @param call - Stop signal and token
 * @example
 * // await convertReport({ tac: 'METAR TTPP=', product: 'METAR', keepRemarks: true }, {});
 */
export async function convertReport(
  job: ConvertJob,
  call: ConvertCall,
): Promise<ConvertedFields> {
  const { product } = job;
  const tac = oneLine(job.tac, product);
  const base = { signal: call.signal, token: call.token };
  const decoded = await postJson<DecodeWire>(
    '/decode-tac',
    { tac, product },
    { ...base, timeoutMs: WORK_TIMEOUTS.decode },
  );
  const lint = await postJson<LintWire>(
    '/lint-tac',
    { tac, product },
    { ...base, timeoutMs: WORK_TIMEOUTS.lint },
  );
  const converted = await postJson<ConvertWire>(
    '/convert',
    { tac, product, keep_remarks: job.keepRemarks },
    { ...base, timeoutMs: WORK_TIMEOUTS.convert },
  );
  return convertedFields(tac, product, decoded, lint, converted);
}

/** Answers that refuse this report; the next report can still convert. */
const REFUSED = new Set([400, 413, 422]);

/**
 * Whether the service refuses only this report.
 * @param error - Error of a request
 * @example
 * // isRefused(new TypeError('offline')); // false
 */
export function isRefused(error: unknown): error is WorkApiError {
  return error instanceof WorkApiError && REFUSED.has(error.status ?? 0);
}

/**
 * Report fields when the service refuses one report, or null for a failure
 * that also stops the reports after it.
 * @param job - Report
 * @param error - What the request gave
 * @example
 * // refusedFields(job, new TypeError('offline')); // null
 */
export function refusedFields(job: ConvertJob, error: unknown): ConvertedFields | null {
  if (!isRefused(error)) {
    return null;
  }
  return {
    product: job.product,
    outcome: 'failed',
    xml: null,
    complete: false,
    notes: [],
    groups: [],
    stop: null,
    failure: error.message,
  };
}

/**
 * Report fields from the three answers.
 * @example
 * // convertedFields('', 'METAR', decoded, lint, converted);
 */
export function convertedFields(
  tac: string,
  product: string,
  decoded: DecodeWire,
  lint: LintWire,
  converted: ConvertWire,
): ConvertedFields {
  const span = spanMapper(tac);
  const outcome = convertOutcome(tac, converted);
  return {
    product,
    outcome: outcome.xml === null ? 'failed' : 'converted',
    xml: outcome.xml,
    complete: outcome.complete,
    notes: toNotes(lint.issues.map(span), outcome.issues),
    groups: withResiduals(
      mergeGroups(tac, decoded.segments.map(span)),
      decoded.residuals.map(span),
    ),
    stop: outcome.stop,
    failure: outcome.failure,
  };
}

/**
 * Outcome of one convert answer. `xml` is null when a report failed.
 * @example
 * const outcome = { stop: null, failure: null, issues: [], xml: '<iwxxm:METAR/>', complete: true };
 */
export interface ConvertOutcome {
  stop: StopPoint | null;
  failure: string | null;
  issues: IssueWire[];
  xml: string | null;
  complete: boolean;
}

/**
 * Document, stop point and findings of a convert answer. The page shows one
 * document, so text with more than one report is not complete in it.
 * @param tac - Text as sent
 * @param converted - Convert answer
 * @example
 * // convertOutcome('METAR TTPP 111800Z=', converted);
 */
export function convertOutcome(tac: string, converted: ConvertWire): ConvertOutcome {
  const spans = reportSpanMappers(
    tac,
    converted.reports.map((report) => report.tac),
  );
  const reports = converted.reports.map((report, index) => {
    const span = spans[index] as SpanMapper;
    return {
      ...report,
      issues: report.issues.map(span),
      stop: toStop(report.stopped_at && span(report.stopped_at)),
    };
  });
  const failing = reports.find((report) => !report.ok);
  return {
    stop: failing?.stop ?? null,
    failure: failing && !failing.stop ? firstError(failing.issues) : null,
    issues: reports.flatMap((report) => report.issues),
    xml: failing ? null : (reports[0]?.iwxxm ?? null),
    complete: reports.length === 1 && reports.every((report) => report.complete),
  };
}

/** Message of the first error in a list of findings. */
function firstError(issues: IssueWire[]): string | null {
  return issues.find((issue) => issue.severity === 'error')?.message ?? null;
}

export { checkState, stepsDone, validateReport } from './validateFlow';

/** Re-export for callers that reset validation. */
export { VALIDATION_NOT_RUN };

/** Most reports one run converts; the Files list keeps as many (ADV-FE-11). */
export const MAX_RUN_REPORTS = 200;

/**
 * Check the text before a run.
 * @param text - Text of the editor
 * @param count - Number of reports in it
 * @example
 * // inputProblem('', 1); // 'Paste or type a report first.'
 */
export function inputProblem(text: string, count: number): string | null {
  if (!text.trim()) {
    return WORK_COPY.emptyReport;
  }
  if (text.length > MAX_TAC_CHARS) {
    return WORK_COPY.tooLong;
  }
  return count > MAX_RUN_REPORTS ? WORK_COPY.tooManyReports : null;
}
