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

const OBS_ZULU =
  /^(?:METAR|SPECI|TAF)\s+(?:(?:AMD|COR)\s+)?[A-Z][A-Z0-9]{3}\s+(\d{6})Z\b/im;

const AHL_SHAPED = /^[A-Z]{2}[A-Z]{2}\d{2}\s+[A-Z]{4}\s+\d/i;

const BULLETIN_ID = /^[A-Z]{4}\d{2}$/;
const ISSUING_CENTER = /^[A-Z]{4}$/;

/**
 * Context for inferring an operator AHL from the workbench.
 *
 * @example
 * const _ = true;
 */
export interface InferOperatorAhlContext {
  product?: string;
  bulletinId?: string;
  issuingCenter?: string;
}

/**
 * First non-blank line in a TAC paste.
 * @param text - Raw paste
 */
function firstNonemptyLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const stripped = line.trim();
    if (stripped) {
      return stripped;
    }
  }
  return '';
}

/**
 * Return paste text without its first non-empty line.
 * @param text - Raw paste
 */
function bodyAfterFirstLine(text: string): string {
  let skipped = false;
  const kept: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!skipped && line.trim()) {
      skipped = true;
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n').trim();
}

/**
 * Read ddhhmm from the first METAR/SPECI/TAF observation time group.
 * @param text - TAC fragment
 */
function observationYygggg(text: string): string | null {
  OBS_ZULU.lastIndex = 0;
  const match = OBS_ZULU.exec(text);
  if (!match?.[1]) {
    return null;
  }
  return match[1];
}

/**
 * Data type designators (TT) the convert API accepts for each product.
 * Mirrors the server table in `tac2iwxxm.bulletin` so the editor never sends a
 * heading that the server rejects for the product.
 */
const AHL_TT_BY_PRODUCT: Record<string, readonly string[]> = {
  METAR: ['SA'],
  SPECI: ['SP', 'SA'],
  TAF: ['FC', 'FT'],
  SIGMET: ['WS', 'WV', 'WC'],
  AIRMET: ['WA'],
  VAA: ['FV'],
  TCA: ['FK'],
  SWXA: ['FN'],
  VONA: ['WM'],
};

/**
 * Whether a heading (or bulletin id) carries a data type the product accepts.
 * An unknown or unresolved product accepts every heading.
 *
 * @param heading - AHL line or TTAAii bulletin id
 * @param product - Resolved convert product, for example `TAF`
 * @returns False only when the product is known and the TT does not fit
 * @example
 * const _ = true;
 */
export function ahlFitsProduct(heading: string, product: string | undefined): boolean {
  const allowed = AHL_TT_BY_PRODUCT[(product ?? '').trim().toUpperCase()];
  if (!allowed) {
    return true;
  }
  return allowed.includes(heading.trim().toUpperCase().slice(0, 2));
}

/**
 * Infer a valid operator AHL from TAC text and conversion-parameter hints.
 *
 * [Corpus: domain §AHL] [Corpus: product F6]
 *
 * @example
 * const _ = true;
 */
export function inferOperatorAhlHeading(
  tacText: string,
  ctx: InferOperatorAhlContext = {},
): ParsedAhlHeading | null {
  const first = firstNonemptyLine(tacText);
  const fromLine = first ? parseOperatorAhlHeading(first) : null;
  if (fromLine) {
    return fromLine;
  }
  const bid = (ctx.bulletinId ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const cccc = (ctx.issuingCenter ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const yygggg = observationYygggg(tacText);
  if (!BULLETIN_ID.test(bid) || !ISSUING_CENTER.test(cccc) || !yygggg) {
    return null;
  }
  // A bulletin id kept from another product (or the SAAA00 default) must not
  // head this TAC: the server rejects a data type that does not fit the product.
  if (!ahlFitsProduct(bid, ctx.product)) {
    return null;
  }
  return parseOperatorAhlHeading(`${bid} ${cccc} ${yygggg}`);
}

/**
 * Remove an AHL-shaped opening line so an operator override can prefix the body.
 *
 * @example
 * const _ = true;
 */
export function peelAhlShapedOpeningLine(tacText: string): string {
  const first = firstNonemptyLine(tacText);
  if (!first) {
    return tacText;
  }
  const normalized = first.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!AHL_SHAPED.test(normalized)) {
    return tacText;
  }
  return bodyAfterFirstLine(tacText);
}

/**
 * Apply operator AHL override to editor TAC (strip shaped opening line, keep body).
 *
 * @example
 * const _ = true;
 */
export function tacTextForOperatorAhl(tacText: string, ahlHeading: string): string {
  const parsed = parseOperatorAhlHeading(ahlHeading);
  if (!parsed) {
    return tacText;
  }
  const body = peelAhlShapedOpeningLine(tacText).trim();
  if (!body) {
    return parsed.ahl;
  }
  if (parseOperatorAhlHeading(firstNonemptyLine(body))) {
    return body;
  }
  return `${parsed.ahl}\n${body}`;
}
