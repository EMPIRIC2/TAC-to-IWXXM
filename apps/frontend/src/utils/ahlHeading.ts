/**
 * Operator AHL heading helpers for Conversion parameters.
 *
 * [Corpus: domain §AHL] [Corpus: api §convert-bulletin]
 */

/** WMO AHL line: TTAAii CCCC YYGGgg [BBB]. */
const AHL_LINE =
  /^([A-Z]{2})([A-Z]{2})(\d{2})\s+([A-Z]{4})\s+(\d{6})(?:\s+([A-Z]{3}))?\s*$/;

/** Operator-facing invalid AHL copy. */
export const AHL_HEADING_INVALID =
  'Use TTAAii CCCC YYGGgg (optional BBB), for example SAUS31 KZNY 121200.';

/**
 * Parsed AHL parts used to sync Bulletin ID / Issuing Center.
 * @example
 * const _ = true;
 */
export interface ParsedAhlHeading {
  ahl: string;
  bulletinId: string;
  issuingCenter: string;
  yygggg: string;
  bbb: string | null;
}

/**
 * Normalize and validate an operator AHL heading line.
 *
 * @param value - Raw field value
 * @returns Parsed parts, or null when empty/invalid
 * @example
 * const _ = true;
 */
export function parseOperatorAhlHeading(value: string): ParsedAhlHeading | null {
  const trimmed = value.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!trimmed) {
    return null;
  }
  const match = AHL_LINE.exec(trimmed);
  if (!match) {
    return null;
  }
  const tt = match[1]!;
  const aa = match[2]!;
  const ii = match[3]!;
  const cccc = match[4]!;
  const yygggg = match[5]!;
  const bbb = match[6] ?? null;
  const ahl = bbb
    ? `${tt}${aa}${ii} ${cccc} ${yygggg} ${bbb}`
    : `${tt}${aa}${ii} ${cccc} ${yygggg}`;
  return {
    ahl,
    bulletinId: `${tt}${aa}${ii}`,
    issuingCenter: cccc,
    yygggg,
    bbb,
  };
}

/**
 * Validation message for a non-empty invalid AHL field.
 *
 * @param value - Raw field value
 * @returns Error message or null
 * @example
 * const _ = true;
 */
export function ahlHeadingFieldError(value: string): string | null {
  if (!value.trim()) {
    return null;
  }
  return parseOperatorAhlHeading(value) ? null : AHL_HEADING_INVALID;
}

/**
 * Convert-time AHL field gate (multi-TAC uses validateMultiTacInput separately).
 *
 * @param ahlHeading - Operator AHL heading field
 * @returns `{ message, code }` when invalid, else null
 * @example
 * const _ = true;
 */
export function ahlConvertPreflight(
  ahlHeading: string | undefined,
): { message: string; code: 'INVALID_AHL' } | null {
  const message = ahlHeadingFieldError(ahlHeading ?? '');
  return message ? { message, code: 'INVALID_AHL' } : null;
}
