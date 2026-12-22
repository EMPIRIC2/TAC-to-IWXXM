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
  NoteLevel,
  StopPoint,
  WorkNote,
  WorkReport,
} from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { detectTacProduct, splitManualEntries } from './tacProduct';
import { readWmoLibraryDefaultsSync } from './wmoLibraryDefaultsSync';
import { WORK_TIMEOUTS, formOf, postForm } from './workApi';
import { WORK_COPY } from './workPagesCopy';

type Schemas = components['schemas'];
type DecodeWire = Schemas['DecodeTacResponse'];
type LintWire = Schemas['LintTacResponse'];
/** A 400 answer and an older server do not send `complete`. */
type ConvertWire = Omit<Schemas['ConversionResponse'], 'complete'> & {
  complete?: boolean;
};
type StopWire = Schemas['ConvertStopPoint'];
/** Body of a 400 "All conversions failed" answer (`detail`). */
interface ErrorDetailWire {
  message: string;
  errors?: string[];
  issues?: Schemas['ConversionIssue'][];
  stopped_at?: StopWire | null;
}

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

/**
 * Note level of an API severity.
 * @example
 * // noteLevel('critical'); // 'error'
 */
export function noteLevel(severity: string | null | undefined): NoteLevel {
  const value = (severity ?? '').toLowerCase();
  if (value === 'critical' || value === 'error') {
    return 'error';
  }
  return value === 'warning' ? 'warning' : 'info';
}

/**
 * Map character offsets from the API back to the report text. Form fields
 * travel with CRLF line ends, so each line break before an offset counts twice,
 * and the API counts code points where the page counts UTF-16 units, so an
 * emoji is one character there and two here (ADV-FE-05).
 * @param tac - Report text as the operator typed it
 * @example
 * // wireOffsets('A\nB')(3); // 2
 */
export function wireOffsets(tac: string): (offset: number) => number {
  // at[n] = page index of the API's n-th character.
  const at: number[] = [];
  let index = 0;
  for (const char of tac) {
    if (char === '\n' && tac[index - 1] !== '\r') {
      at.push(index);
    }
    at.push(index);
    index += char.length;
  }
  const last = at.length;
  return (offset: number) =>
    offset >= 0 && offset < last ? (at[offset] as number) : index + offset - last;
}

/**
 * Lint findings (with spans) then convert-only findings, one per code and message.
 * @example
 * // toNotes([], []);
 */
export function toNotes(
  lint: Schemas['LintIssueModel'][],
  convert: Schemas['ConversionIssue'][],
): WorkNote[] {
  const seen = new Set<string>();
  const out: WorkNote[] = [];
  const add = (note: WorkNote) => {
    const key = `${note.code}|${note.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(note);
    }
  };
  for (const issue of lint) {
    add({
      code: issue.code,
      message: issue.message,
      level: noteLevel(issue.severity),
      ...(typeof issue.start === 'number' && typeof issue.end === 'number'
        ? { start: issue.start, end: issue.end }
        : {}),
    });
  }
  for (const issue of convert) {
    if (issue.source !== 'lint') {
      add({
        code: issue.code ?? 'CONVERT',
        message: issue.message,
        level: noteLevel(issue.severity),
      });
    }
  }
  return out;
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
  segments: Schemas['DecodeSegmentModel'][],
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
  residuals: Schemas['DecodeResidualModel'][],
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
  | 'outcome'
  | 'xml'
  | 'complete'
  | 'notes'
  | 'groups'
  | 'stop'
  | 'failure'
  | 'semanticProfile'
  | 'product'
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
  const decoded = await postForm<DecodeWire>(
    '/decode-tac',
    formOf({ manual_text: tac, product, include_iwxxm: 'true' }),
    { ...base, timeoutMs: WORK_TIMEOUTS.decode },
  );
  call.onStep?.('syntax');
  const lint = await postForm<LintWire>(
    '/lint-tac',
    formOf({ manual_text: tac, product }),
    {
      ...base,
      timeoutMs: WORK_TIMEOUTS.lint,
    },
  );
  call.onStep?.('convert');
  const converted = await postForm<ConvertWire & { detail?: ErrorDetailWire }>(
    '/convert',
    formOf({
      manual_text: tac,
      product,
      // Keep remarks moves both wire flags together (leftover TAC and national remarks).
      include_national_remarks: options.keepRemarks ? 'true' : 'false',
      propagate_residuals_to_remarks: options.keepRemarks ? 'true' : 'false',
      ...storedLibraryFields(),
    }),
    { ...base, timeoutMs: WORK_TIMEOUTS.convert, accept: [400] },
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
  converted: ConvertWire & { detail?: ErrorDetailWire },
): ConvertedFields {
  const span = spanMapper(tac);
  const outcome = convertOutcome(converted, span);
  const lists = wireLists(decoded, lint);
  const failed = outcome.stop !== null || !outcome.xml;
  return {
    product,
    outcome: failed ? 'failed' : 'converted',
    xml: failed ? null : outcome.xml,
    complete: outcome.complete,
    notes: toNotes(lists.lintIssues.map(span), outcome.issues),
    groups: withResiduals(
      mergeGroups(tac, lists.segments.map(span)),
      lists.residuals.map(span),
    ),
    stop: outcome.stop,
    failure: failed && !outcome.stop ? outcome.failure : null,
    semanticProfile: outcome.semanticProfile,
  };
}

/**
 * Lists of the decode and lint answers, empty when absent.
 * @example
 * // wireLists({ product: 'METAR', summary: '' }, { ok: true, product: 'METAR' });
 */
export function wireLists(decoded: DecodeWire, lint: LintWire) {
  return {
    segments: decoded.segments ?? [],
    residuals: decoded.residuals ?? [],
    lintIssues: lint.issues ?? [],
  };
}

/** Item with an optional character span. */
type Spanned = { start?: number | null; end?: number | null };

/**
 * Function that moves an item's span from API offsets to report offsets.
 * @example
 * // spanMapper('A\nB')({ start: 3, end: 4 });
 */
export function spanMapper(tac: string): <T extends Spanned>(item: T) => T {
  const at = wireOffsets(tac);
  return (item) =>
    typeof item.start === 'number' && typeof item.end === 'number'
      ? { ...item, start: at(item.start), end: at(item.end) }
      : item;
}

/**
 * Stop point, failure text and findings of a convert answer (200 or 400).
 * @example
 * // convertOutcome(converted, (x) => x);
 */
export function convertOutcome(
  converted: ConvertWire & { detail?: ErrorDetailWire },
  span: <T extends Spanned>(item: T) => T,
): ConvertOutcome {
  const metadata = (converted.metadata ?? {}) as { semantic_profile?: string };
  const common = {
    xml: converted.results?.[0]?.content ?? null,
    semanticProfile: metadata.semantic_profile ?? null,
    complete: converted.complete,
  };
  const part = converted.detail
    ? detailPart(converted.detail, span)
    : okPart(converted, span);
  return { ...common, ...part };
}

/**
 * Outcome of one convert answer.
 * @example
 * const outcome = { stop: null, failure: null, issues: [], xml: '<iwxxm:METAR/>', semanticProfile: null, complete: true };
 */
export interface ConvertOutcome {
  stop: StopPoint | null;
  failure: string | null;
  issues: Schemas['ConversionIssue'][];
  xml: string | null;
  semanticProfile: string | null;
  complete: boolean | undefined;
}

/** Stop, failure and findings of a 400 answer. */
function detailPart(detail: ErrorDetailWire, span: <T extends Spanned>(item: T) => T) {
  return {
    stop: toStop(detail.stopped_at ? span(detail.stopped_at) : null),
    failure: detail.errors?.[0] ?? detail.message,
    issues: detail.issues ?? [],
  };
}

/** Stop, failure and findings of a 200 answer. */
function okPart(converted: ConvertWire, span: <T extends Spanned>(item: T) => T) {
  return {
    stop: toStop(converted.stopped_at ? span(converted.stopped_at) : null),
    failure: converted.errors?.[0] ?? null,
    issues: converted.issues ?? [],
  };
}

/**
 * Library ids the operator saved in Preferences, as convert form fields; none when not saved.
 * @example
 * // storedLibraryFields();
 */
export function storedLibraryFields(): Record<string, string> {
  const ids = readWmoLibraryDefaultsSync()?.libraryIds;
  if (!ids) {
    return {};
  }
  return {
    conversion_library_id: ids.conversionLibraryId,
    tac_validation_library_id: ids.tacValidationLibraryId,
    iwxxm_validation_library_id: ids.iwxxmValidationLibraryId,
    decoding_library_id: ids.decodingLibraryId,
  };
}

export { layerState, stepsDone, validateReport } from './validateFlow';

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
