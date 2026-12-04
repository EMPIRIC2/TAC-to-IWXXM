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

/**
 * Semantic profile type alias (legacy import path).
 *
 * @deprecated Prefer importing from `@/utils/semanticProfile` (EV-093).
 */
export type { IwxxmProfile } from '@/utils/semanticProfile';

export {
  coerceIwxxmProfile,
  DEFAULT_SEMANTIC_PROFILE,
  hydrateSemanticProfile,
  isCaEcccProfile,
  SEMANTIC_PROFILE_OPTIONS,
  wireSemanticProfile,
} from '@/utils/semanticProfile';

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

/** Products whose TAC is a multi-line document (must not be line-split). */
const MULTILINE_TEMPLATE_PRODUCTS = new Set<string>([
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
  'IWXXM',
]);

/**
 * Whether a non-empty line opens a TAF rather than continuing one.
 *
 * Mirrors backend ``tac2iwxxm.taf_lines.starts_taf_report`` so Convert result
 * slots stay aligned with `/api/v1/convert` after continuation join.
 *
 * @param line - One non-empty TAC line
 * @returns True when the line begins a station report
 * @example
 * const _ = true;
 */
export function startsTafReport(line: string): boolean {
  return /^(?:TAF\s+)?(?:(?:AMD|COR)\s+)?[A-Z][A-Z0-9]{3}\b/i.test(line.trim());
}

/**
 * Join TAF continuation lines onto the report that opened them.
 *
 * Mirrors backend ``tac2iwxxm.taf_lines.join_taf_lines``.
 *
 * @param lines - Non-empty lines in paste order
 * @returns One string per TAF
 * @example
 * const _ = true;
 */
export function joinTafLines(lines: string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (!text) {
      continue;
    }
    if (joined.length > 0 && !startsTafReport(text)) {
      joined[joined.length - 1] = `${joined[joined.length - 1]} ${text}`;
    } else {
      joined.push(text);
    }
  }
  return joined;
}

/**
 * Split manual TAC input into conversion entries (mirrors backend
 * ``split_manual_entries``).
 *
 * METAR/SPECI: one entry per non-empty line.
 * TAF: join continuation lines onto the opening station line.
 * SIGMET/AIRMET/VAA/TCA/SWXA/VONA/IWXXM: entire buffer is one document.
 *
 * @param manualText - Editor buffer
 * @param product - Resolved convert product
 * @returns Entry texts in convert order
 * @example
 * const _ = true;
 */
export function splitManualEntries(
  manualText: string,
  product: ConvertProduct | string,
): string[] {
  if (!manualText) {
    return [];
  }
  const productU = product.trim().toUpperCase();
  if (MULTILINE_TEMPLATE_PRODUCTS.has(productU)) {
    const text = manualText.trim();
    return text ? [text] : [];
  }
  const lines = manualText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (productU === 'TAF') {
    return joinTafLines(lines);
  }
  return lines;
}
