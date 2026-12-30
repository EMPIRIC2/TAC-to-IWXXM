/**
 * Detect TAC product keyword for F6.e auto product selection (UJ-005).
 *
 * Mirrors backend `_detect_product` for METAR/SPECI and extends to F6 + F28/F32
 * products when an explicit keyword appears in the TAC body.
 */

export const TAC_PRODUCTS = [
  'AIRMET',
  'METAR',
  'SIGMET',
  'SPECI',
  'TAF',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
] as const;

/** Wire products including IWXXM pass-through (F7.t / EV-060 / #1003). */
export const CONVERT_PRODUCTS = [...TAC_PRODUCTS, 'IWXXM'] as const;

/**
 * Type `TacProduct`.
 * @example
 * const _ = true;
 */
export type TacProduct = (typeof TAC_PRODUCTS)[number];

/**
 * Type `ConvertProduct`.
 * @example
 * const _ = true;
 */
export type ConvertProduct = (typeof CONVERT_PRODUCTS)[number];

/**
 * Type `TacProductSelection`.
 * @example
 * const _ = true;
 */
export type TacProductSelection = ConvertProduct | 'auto';

/**
 * Whether a stored/UI product string is a known convert selection (incl. auto).
 *
 * @param value - Candidate product string
 * @returns True when `value` is auto or a CONVERT_PRODUCTS member
 * @example
 * const _ = true;
 */
export function isConvertProductSelection(value: string): value is TacProductSelection {
  return value === 'auto' || (CONVERT_PRODUCTS as readonly string[]).includes(value);
}

const PRODUCT_RE =
  /\b(AIRMET|SIGMET|SPECI|METAR|TAF|VAA|TCA|SWXA|VONA|SWX\s+ADVISORY|VOLCANIC\s+ASH|TROPICAL\s+CYCLONE)\b/i;

/**
 * Detect a TAC product from text. Defaults to METAR when no keyword is found.
 *
 * @param tacText - Raw TAC or bulletin fragment
 * @param defaultProduct - Fallback when no keyword matches
 * @returns Uppercase product enum value
 * @example
 * const _ = true;
 */
export function detectTacProduct(
  tacText: string,
  defaultProduct: TacProduct = 'METAR',
): TacProduct {
  const match = tacText.match(PRODUCT_RE);
  if (!match) {
    return defaultProduct;
  }
  const token = match[1]!.toUpperCase().replace(/\s+/g, ' ');
  if (token.startsWith('VOLCANIC')) {
    return 'VAA';
  }
  if (token.startsWith('TROPICAL')) {
    return 'TCA';
  }
  if (token.startsWith('SWX')) {
    return 'SWXA';
  }
  if ((TAC_PRODUCTS as readonly string[]).includes(token)) {
    return token as TacProduct;
  }
  return defaultProduct;
}

/**
 * Resolve UI product selection to the multipart `product` value required by the API.
 *
 * @param selection - UI picker value (`auto` or explicit product)
 * @param tacText - TAC used for auto-detect
 * @example
 * const _ = true;
 */
export function resolveConvertProduct(
  selection: TacProductSelection,
  tacText: string,
): ConvertProduct {
  if (selection === 'auto') {
    return detectTacProduct(tacText);
  }
  return selection;
}
