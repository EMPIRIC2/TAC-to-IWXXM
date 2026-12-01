/**
 * Operator-facing convert / validate feedback helpers.
 *
 * Plain language only — no planning ids. [Corpus: ui-style] [Corpus: journeys]
 */

/** Spacing tip appended when a WMO abbreviated heading blocks convert. */
export const HEADING_SPACING_TIP =
  'Keep single spaces between TTAAii, CCCC, and YYGGgg. Extra spaces or missing groups block convert.';

/** Toast / banner when national remarks were omitted. */
export const REMARKS_OMITTED_OUTCOME =
  'National remarks after RMK/RMKS were left out of the IWXXM result.';

/** Toast when national remarks were kept in IWXXM. */
export const REMARKS_RETAINED_OUTCOME =
  'National remarks after RMK/RMKS were kept in the IWXXM result.';

/** Toast when a remarks-like token stayed residual while remarks are enabled. */
export const REMARKS_MARKER_RESIDUAL_OUTCOME =
  'A remarks-like token stayed residual — remarks were not mapped into IWXXM. Check Decoder residuals.';

/** Toast when the operator turned national remarks off. */
export const REMARKS_TOGGLE_OFF_OUTCOME =
  'National remarks toggle is off — RMK/RMKS content was omitted from IWXXM.';

/** Toast when leftover-TAC fold was requested. */
export const RESIDUALS_FOLD_REQUESTED_OUTCOME =
  'Leftover TAC fold is on. Check Decoder residuals and IWXXM remarks after convert.';

/**
 * Enrich a convert failure message when the heading / AHL path blocked convert.
 *
 * @param message - API or fallback message
 * @param code - Optional stable issue / detail code
 * @returns Operator-facing message (may append the spacing tip)
 * @example
 * enrichConvertFailureMessage('bad', 'INVALID_AHL');
 */
export function enrichConvertFailureMessage(
  message: string,
  code?: string | null,
): string {
  const trimmed = message.trim();
  const upper = (code ?? '').trim().toUpperCase();
  const isHeadingBlock =
    upper === 'INVALID_AHL' ||
    upper === 'BULLETIN_SPLIT_FAILED' ||
    /abbreviated heading/i.test(trimmed) ||
    /TTAAii/i.test(trimmed);
  if (!isHeadingBlock) {
    return trimmed || message;
  }
  if (/single spaces between TTAAii/i.test(trimmed)) {
    return trimmed;
  }
  if (!trimmed) {
    return HEADING_SPACING_TIP;
  }
  return `${trimmed} ${HEADING_SPACING_TIP}`;
}

/**
 * Issue-shaped input for remarks outcome (code only).
 * @example
 * const _ = true;
 */
export interface RemarksOutcomeIssue {
  code?: string | null;
}

/**
 * Choose a short remarks / residuals outcome line after a convert.
 *
 * Prefer concrete toggle feedback over repeating profile defaults every time.
 *
 * @param input.issues - Convert response issues
 * @param input.includeNationalRemarks - Toggle state sent on the request
 * @param input.propagateResiduals - Leftover-TAC fold toggle
 * @returns Operator line, or null when no outcome note is needed
 * @example
 * resolveRemarksOutcomeFeedback({ issues: [], includeNationalRemarks: true });
 */
export function resolveRemarksOutcomeFeedback(input: {
  issues?: readonly RemarksOutcomeIssue[] | null;
  includeNationalRemarks?: boolean | null;
  propagateResiduals?: boolean | null;
}): string | null {
  const codes = new Set(
    (input.issues ?? [])
      .map((issue) => (issue.code ?? '').trim().toUpperCase())
      .filter(Boolean),
  );
  if (input.includeNationalRemarks === false) {
    return REMARKS_TOGGLE_OFF_OUTCOME;
  }
  if (codes.has('REMARKS_MARKER_RESIDUAL')) {
    return REMARKS_MARKER_RESIDUAL_OUTCOME;
  }
  if (codes.has('REMARKS_RETAINED')) {
    return REMARKS_RETAINED_OUTCOME;
  }
  if (codes.has('REMARKS_EXCLUDED')) {
    return REMARKS_OMITTED_OUTCOME;
  }
  if (input.propagateResiduals === true) {
    return RESIDUALS_FOLD_REQUESTED_OUTCOME;
  }
  return null;
}

/**
 * Read a stable convert error code when present on a thrown Error.
 *
 * @param error - Caught value from convert
 * @returns Code string or undefined
 * @example
 * convertErrorCode(new Error('x'));
 */
export function convertErrorCode(error: unknown): string | undefined {
  if (!(error instanceof Error) || !('code' in error)) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Operator-facing convert catch message (heading tip when applicable).
 *
 * @param error - Caught value from convert
 * @returns Enriched message for toast / status banner
 * @example
 * convertCatchMessage(new Error('fail'));
 */
export function convertCatchMessage(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : 'Conversion failed. Please check the input and try again.';
  return enrichConvertFailureMessage(raw, convertErrorCode(error));
}
