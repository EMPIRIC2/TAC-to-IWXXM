/**
 * Map convert response fields onto Failed-TAC cue spans.
 *
 * Soft-preview still uses ``failed_spans`` when ``ok=false``. Hard convert usually
 * omits ``failed_spans`` but still raises quarantine / incomplete codes on
 * ``issues[]`` — map those so FailedTacCue surfaces without soft-preview.
 *
 * [Corpus: domain §Translation-failed quarantine] [Corpus: api] [Corpus: product §F10]
 */

/** Issue codes that should show the Failed-TAC cue on hard convert. */
export const FAILED_TAC_CUE_ISSUE_CODES = new Set([
  'TRANSLATION_FAILED',
  'INCOMPLETE_ISSUE_TIME',
]);

/**
 * Span-shaped input from OpenAPI ``FailedSpan`` or ``ConversionIssue``.
 * @example
 * const _ = true;
 */
export interface FailedTacCueSpanSource {
  start?: number | null;
  end?: number | null;
  code?: string | null;
  message?: string | null;
}

/**
 * Normalized cue span for FailedTacCue / TacEditor.
 * @example
 * const _ = true;
 */
export interface FailedTacCueSpan {
  start: number;
  end: number;
  code?: string;
  message?: string;
}

/**
 * True when an issue code should drive the Failed-TAC cue on hard convert.
 *
 * @param code - Convert / lint issue code
 * @returns Whether the code maps to a Failed-TAC cue
 * @example
 * const _ = true;
 */
export function isFailedTacCueIssueCode(code?: string | null): boolean {
  return FAILED_TAC_CUE_ISSUE_CODES.has((code ?? '').trim().toUpperCase());
}

/**
 * Normalize API failed_spans into cue spans (drop incomplete locators).
 *
 * @param spans - Raw ``failed_spans`` from convert
 * @returns Spans with integer start/end
 * @example
 * const _ = true;
 */
function normalizeApiFailedSpans(
  spans: readonly FailedTacCueSpanSource[] | null | undefined,
): FailedTacCueSpan[] {
  const out: FailedTacCueSpan[] = [];
  for (const span of spans ?? []) {
    if (typeof span.start !== 'number' || typeof span.end !== 'number') {
      continue;
    }
    if (span.end <= span.start) {
      continue;
    }
    const code = span.code?.trim();
    const message = span.message?.trim();
    out.push({
      start: span.start,
      end: span.end,
      ...(code ? { code } : {}),
      ...(message ? { message } : {}),
    });
  }
  return out;
}

/**
 * Prefer issue start/end when both are present and ordered; else full buffer.
 *
 * @param issue - Cue-triggering issue
 * @param fallbackEnd - End offset when locators are missing
 * @returns Inclusive-exclusive span ends
 * @example
 * const _ = true;
 */
function cueSpanRange(
  issue: FailedTacCueSpanSource,
  fallbackEnd: number,
): { start: number; end: number } {
  if (
    typeof issue.start === 'number' &&
    typeof issue.end === 'number' &&
    issue.end > issue.start
  ) {
    return { start: issue.start, end: issue.end };
  }
  return { start: 0, end: fallbackEnd };
}

/**
 * Build cue spans from quarantine / incomplete issue codes.
 *
 * @param issues - Convert ``issues[]``
 * @param tacLength - Paste buffer length for full-report fallback span
 * @returns One span per cue-triggering issue
 * @example
 * const _ = true;
 */
function spansFromCueIssues(
  issues: readonly FailedTacCueSpanSource[] | null | undefined,
  tacLength: number,
): FailedTacCueSpan[] {
  const out: FailedTacCueSpan[] = [];
  const fallbackEnd = Math.max(1, tacLength);
  for (const issue of issues ?? []) {
    if (!isFailedTacCueIssueCode(issue.code)) {
      continue;
    }
    const code = (issue.code ?? '').trim().toUpperCase();
    const message = issue.message?.trim();
    const range = cueSpanRange(issue, fallbackEnd);
    out.push({
      start: range.start,
      end: range.end,
      code,
      ...(message ? { message } : {}),
    });
  }
  return out;
}

/**
 * Resolve Failed-TAC cue spans for soft-preview soft-fail or hard-convert quarantine.
 *
 * @param input.softPreview - Whether the convert request used ``preview=true``
 * @param input.ok - Convert envelope ``ok``
 * @param input.failedSpans - API ``failed_spans`` (preview path)
 * @param input.issues - API ``issues`` (hard-convert quarantine codes)
 * @param input.tacLength - Editor / ``tac_input`` length for synthetic spans
 * @returns Spans for FailedTacCue, or empty when no cue applies
 * @example
 * const _ = true;
 */
export function resolveFailedTacCueSpans(input: {
  softPreview?: boolean;
  ok?: boolean | null;
  failedSpans?: readonly FailedTacCueSpanSource[] | null;
  issues?: readonly FailedTacCueSpanSource[] | null;
  tacLength?: number;
}): FailedTacCueSpan[] {
  const softFail = Boolean(input.softPreview && input.ok === false);
  const apiSpans = normalizeApiFailedSpans(input.failedSpans);

  if (softFail) {
    return apiSpans;
  }
  if (input.softPreview) {
    return [];
  }

  // Hard convert: prefer API spans when present; else map cue issue codes.
  if (apiSpans.length > 0) {
    return apiSpans;
  }
  return spansFromCueIssues(input.issues, Math.max(0, input.tacLength ?? 0));
}
