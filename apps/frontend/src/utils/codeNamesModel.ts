/**
 * Code names page model: four alphabetical groups, product chips, search,
 * and the status line. [Corpus: fr FR-044] [Corpus: ui-style §Code names]
 */

/** Product chips, in order. */
export const CODE_PRODUCTS = [
  'All',
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
] as const;

/**
 * Product chip.
 * @example
 * const _ = true;
 */
export type CodeProduct = (typeof CODE_PRODUCTS)[number];

/** Groups: id, range label, first and last letter. */
export const CODE_GROUPS = [
  { id: 'af', range: 'A to F', from: 'A', to: 'F' },
  { id: 'gm', range: 'G to M', from: 'G', to: 'M' },
  { id: 'ns', range: 'N to S', from: 'N', to: 'S' },
  { id: 'tz', range: 'T to Z', from: 'T', to: 'Z' },
] as const;

/**
 * Group id.
 * @example
 * const _ = true;
 */
export type CodeGroupId = (typeof CODE_GROUPS)[number]['id'];

/**
 * One code name.
 * @example
 * const _ = true;
 */
export interface CodeRow {
  code: string;
  meaning: string;
  products: string[];
  definedIn: string;
}

/**
 * Map a dictionary item.
 *
 * @param raw - Item from GET /code-name-dictionary
 * @returns Page row
 * @example
 * const _ = true;
 */
export function toCodeRow(raw: {
  code: string;
  meaning?: string;
  products?: string[];
  wmo_amendment?: string | null;
}): CodeRow {
  return {
    code: raw.code,
    meaning: raw.meaning ?? '',
    products: raw.products ?? [],
    definedIn: raw.wmo_amendment ?? '',
  };
}

/**
 * Group of a code by its first letter; digits and others go first.
 *
 * @param code - Code name
 * @returns Group id
 * @example
 * const _ = true;
 */
export function groupOf(code: string): CodeGroupId {
  const first = code.trim().charAt(0).toUpperCase();
  const group = CODE_GROUPS.find(
    (candidate) => first >= candidate.from && first <= candidate.to,
  );
  return group?.id ?? 'af';
}

/**
 * Rows that match the chip and the search, by group, sorted by code.
 *
 * @param rows - All codes
 * @param product - Chip
 * @param query - Search text
 * @returns Rows by group
 * @example
 * const _ = true;
 */
export function groupCodes(
  rows: CodeRow[],
  product: CodeProduct,
  query: string,
): Record<CodeGroupId, CodeRow[]> {
  const needle = query.trim().toLowerCase();
  const out: Record<CodeGroupId, CodeRow[]> = { af: [], gm: [], ns: [], tz: [] };
  const shown = rows
    .filter((row) => product === 'All' || row.products.includes(product))
    .filter(
      (row) =>
        !needle ||
        row.code.toLowerCase().includes(needle) ||
        row.meaning.toLowerCase().includes(needle),
    )
    .sort((a, b) => a.code.localeCompare(b.code));
  for (const row of shown) {
    out[groupOf(row.code)].push(row);
  }
  return out;
}

/**
 * Group hint, such as "14 codes." or "6 codes used in SIGMET."
 *
 * @param count - Rows shown
 * @param product - Chip
 * @returns Hint
 * @example
 * const _ = true;
 */
export function codeGroupHint(count: number, product: CodeProduct): string {
  const noun = count === 1 ? 'code' : 'codes';
  return product === 'All'
    ? `${count} ${noun}.`
    : `${count} ${noun} used in ${product}.`;
}

/**
 * Line in an empty group.
 *
 * @param product - Chip
 * @param query - Search text
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function emptyGroupText(product: CodeProduct, query: string): string {
  if (query.trim()) {
    return 'No codes in this range match your search.';
  }
  return product === 'All'
    ? 'No codes in this range.'
    : `No codes in this range are used in ${product}.`;
}

/**
 * Status line under the chips.
 *
 * @param total - All codes
 * @param shown - Codes after chip and search
 * @param product - Chip
 * @param openRange - Range of the open group, or null
 * @returns Status line
 * @example
 * const _ = true;
 */
export function codeStatus(
  total: number,
  shown: number,
  product: CodeProduct,
  openRange: string | null,
): string {
  const head =
    product === 'All' && shown === total
      ? `${total} code names`
      : product === 'All'
        ? `${shown} of ${total} code names`
        : `${shown} ${shown === 1 ? 'code' : 'codes'} used in ${product}`;
  return openRange ? `${head} · showing ${openRange}` : head;
}
