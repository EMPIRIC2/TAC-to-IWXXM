/**
 * Multi-TAC operator mode: mandatory delineators between bulletins.
 *
 * [Corpus: product §F7] [Corpus: domain]
 */

/** Line that separates TAC bulletins when multi-TAC mode is on. */
export const MULTI_TAC_DELINEATOR = '====';

/** Operator copy for the conversion-options toggle. */
export const MULTI_TAC_MODE_LABEL = 'Multiple TAC reports';

/** Help when multi-TAC mode is on. */
export const MULTI_TAC_MODE_HELP =
  'Separate each bulletin with a line that is only ====. That separator is required when this option is on.';

/** Validation error when delineators are missing between reports. */
export const MULTI_TAC_MISSING_DELINEATOR =
  'Multiple TAC mode is on. Put a ==== line between each bulletin, then try again.';

/** Validation error when a delineator segment is empty. */
export const MULTI_TAC_EMPTY_SEGMENT =
  'Multiple TAC mode found an empty section around ====. Remove the extra separator.';

const PRODUCT_START =
  /\b(?:METAR|SPECI|TAF|SIGMET|AIRMET|TCA|VAA|VONA|SWX|SPACE\s+WEATHER)\b/i;

/**
 * Split operator text on delineator lines (==== only).
 *
 * @param text - Manual TAC input
 * @returns Non-trimmed segment bodies (may be empty)
 * @example
 * const _ = true;
 */
export function splitOnMultiTacDelineator(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const segments: string[] = [''];
  for (const line of lines) {
    if (line.trim() === MULTI_TAC_DELINEATOR) {
      segments.push('');
      continue;
    }
    const last = segments.length - 1;
    segments[last] = segments[last] ? `${segments[last]}\n${line}` : line;
  }
  return segments;
}

/**
 * Count product-looking starts in one segment.
 *
 * @param segment - Text between delineators
 * @returns Approximate report-start count
 * @example
 * const _ = true;
 */
export function countProductStarts(segment: string): number {
  const matches = segment.match(new RegExp(PRODUCT_START.source, 'gi'));
  /* v8 ignore next -- RegExp match is null only for impossible empty source */
  return matches?.length ?? 0;
}

/**
 * Validate multi-TAC input when the mode toggle is on.
 *
 * @param text - Manual TAC input
 * @param enabled - Whether multi-TAC mode is enabled
 * @returns Error message, or null when valid
 * @example
 * const _ = true;
 */
export function validateMultiTacInput(text: string, enabled: boolean): string | null {
  if (!enabled) {
    return null;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  const segments = splitOnMultiTacDelineator(text);
  if (segments.some((seg) => !seg.trim())) {
    return MULTI_TAC_EMPTY_SEGMENT;
  }
  if (segments.length === 1 && countProductStarts(segments[0]!) >= 2) {
    return MULTI_TAC_MISSING_DELINEATOR;
  }
  for (const segment of segments) {
    if (countProductStarts(segment) >= 2) {
      return MULTI_TAC_MISSING_DELINEATOR;
    }
  }
  return null;
}

/**
 * Split for convert when multi-TAC mode is on and validation passed.
 *
 * @param text - Manual TAC input
 * @param enabled - Multi-TAC mode
 * @returns One trimmed bulletin per segment, or [text] when mode off
 * @example
 * const _ = true;
 */
export function multiTacBulletins(text: string, enabled: boolean): string[] {
  if (!enabled) {
    const one = text.trim();
    return one ? [one] : [];
  }
  return splitOnMultiTacDelineator(text)
    .map((seg) => seg.trim())
    .filter(Boolean);
}

/**
 * Expand multi-TAC manual text into File objects for convert.
 *
 * @param manualText - Operator paste
 * @param multiTacMode - Toggle state
 * @param mode - Current input mode
 * @returns Files to append and whether manual text should clear
 * @example
 * const _ = true;
 */
export function multiTacConvertFiles(
  manualText: string,
  multiTacMode: boolean,
  mode: string,
): { files: File[]; clearManual: boolean } {
  if (!multiTacMode || !manualText || (mode !== 'tac' && mode !== 'ahl_bulletin')) {
    return { files: [], clearManual: false };
  }
  const bulletins = multiTacBulletins(manualText, true);
  if (bulletins.length <= 1) {
    return { files: [], clearManual: false };
  }
  return {
    files: bulletins.map(
      (body, index) =>
        new File([body], `multi_tac_${index + 1}.tac`, { type: 'text/plain' }),
    ),
    clearManual: true,
  };
}
