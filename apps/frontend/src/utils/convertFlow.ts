/**
 * The Convert flow in three steps (Decode, TAC syntax, Convert) and the
 * separate Validate step (XSD, Schematron). Each step is one API call, so
 * the working panel shows the real step and Cancel stops the call.
 * [Corpus: fr FR-085 FR-086] [Corpus: api §convert §decode-tac §lint-tac §validate]
 */
import type { components } from '@/generated/openapi';
import type {
  ConvertOptions,
  DecodedGroup,
  StopPoint,
  WorkNote,
  WorkReport,
} from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { detectTacProduct, splitManualEntries } from './tacProduct';
import { WORK_TIMEOUTS, postJson } from './workApi';
import { WORK_COPY } from './workPagesCopy';

type Schemas = components['schemas'];
type DecodeWire = Schemas['DecodeResponse'];
type LintWire = Schemas['LintResponse'];
type ConvertWire = Schemas['ConvertResponse'];
type IssueWire = Schemas['Issue'];
type StopWire = Schemas['ConvertStopPoint'];

/** Steps of the convert, in order. */
export const CONVERT_STEPS = ['decode', 'syntax', 'convert'] as const;
/**
 * One convert step.
 * @example
 * const step = 'decode';
 */
export type ConvertStep = (typeof CONVERT_STEPS)[number];

/** Largest report the page sends. */
export const MAX_TAC_CHARS = 100_000;

/** Item with an optional character span. */
type Spanned = { start?: number | null; end?: number | null };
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
 * Product to send: the chosen type, or the detected one.
 * @example
 * // resolveProduct('METAR TTPP', 'auto'); // 'METAR'
 */
export function resolveProduct(tac: string, choice: string): string {
  return choice === 'auto' ? detectTacProduct(tac) : choice;
}

/**
 * Reports to convert: the whole text, or one per report when Multiple reports is on.
 * @example
 * // splitReports('METAR A=\nMETAR B=', 'METAR', true).length; // 2
 */
export function splitReports(
  text: string,
  product: string,
  multiple: boolean,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  return multiple ? splitManualEntries(trimmed, product) : [trimmed];
}

/**
 * Call-site options for one convert.
 * @example
 * const call = { token: 'jwt', onStep: (step) => step };
 */
export interface ConvertCall {
  signal?: AbortSignal;
  token?: string;
  onStep?: (step: ConvertStep) => void;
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
 * @param tac - Report text
 * @param options - Report options
 * @param call - Cancel signal, token and step callback
 * @example
 * // await convertReport('METAR TTPP 111800Z=', DEFAULT_CONVERT_OPTIONS, {});
 */
export async function convertReport(
  tac: string,
  options: ConvertOptions,
  call: ConvertCall,
): Promise<ConvertedFields> {
  const product = resolveProduct(tac, options.product);
  const base = { signal: call.signal, token: call.token };
  call.onStep?.('decode');
  const decoded = await postJson<DecodeWire>(
    '/decode-tac',
    { tac, product },
    { ...base, timeoutMs: WORK_TIMEOUTS.decode },
  );
  call.onStep?.('syntax');
  const lint = await postJson<LintWire>(
    '/lint-tac',
    { tac, product },
    { ...base, timeoutMs: WORK_TIMEOUTS.lint },
  );
  call.onStep?.('convert');
  const converted = await postJson<ConvertWire>(
    '/convert',
    { tac, product },
    { ...base, timeoutMs: WORK_TIMEOUTS.convert },
  );
  return convertedFields(tac, product, decoded, lint, converted);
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
 * Check the report before sending it.
 * @param text - Report text
 * @param options - Report options, to count the reports of a Multiple reports run
 * @example
 * // inputProblem(''); // 'Paste or type a report first.'
 */
export function inputProblem(
  text: string,
  options: Pick<ConvertOptions, 'product' | 'multiple'> = {
    product: 'auto',
    multiple: false,
  },
): string | null {
  if (!text.trim()) {
    return WORK_COPY.emptyReport;
  }
  if (text.length > MAX_TAC_CHARS) {
    return WORK_COPY.tooLong;
  }
  const count = options.multiple
    ? splitReports(text, resolveProduct(text, options.product), true).length
    : 1;
  return count > MAX_RUN_REPORTS ? WORK_COPY.tooManyReports : null;
}
