/**
 * Operator-facing convert remarks outcome helpers (T025).
 * [Corpus: ui-style] [Corpus: product F21]
 */

/** Toast when national remarks were left out of IWXXM. */
export const REMARKS_OMITTED_OUTCOME =
  'National remarks after RMK/RMKS were left out of the IWXXM result.';

/** Toast when national remarks were kept in IWXXM. */
export const REMARKS_RETAINED_OUTCOME =
  'National remarks after RMK/RMKS were kept in the IWXXM result.';

/** Toast when a remarks-like token stayed residual. */
export const REMARKS_MARKER_RESIDUAL_OUTCOME =
  'A remarks-like token stayed residual — remarks were not mapped into IWXXM. Check Decoder residuals.';

/** Toast when the national remarks toggle is off. */
export const REMARKS_TOGGLE_OFF_OUTCOME =
  'National remarks toggle is off — RMK/RMKS content was omitted from IWXXM.';

/**
 * Minimal issue shape used to pick remarks outcome copy.
 *
 * @property code - Optional convert issue code
 * @example
 * const _ = true;
 */
export interface RemarksOutcomeIssue {
  code?: string | null;
}

/**
 * Pick a short operator toast/note for remarks convert outcome.
 *
 * @param input.issues - Convert issues that may include remarks codes
 * @param input.includeNationalRemarks - National remarks toggle state
 * @returns Plain-language outcome, or null when none applies
 * @example
 * const _ = true;
 */
export function resolveRemarksOutcomeFeedback(input: {
  issues?: readonly RemarksOutcomeIssue[] | null;
  includeNationalRemarks?: boolean | null;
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
  return null;
}
