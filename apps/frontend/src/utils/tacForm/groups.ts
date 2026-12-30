/**
 * Which field a coded group of a METAR, SPECI or TAF belongs to.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */

const COMPASS = '(?:N|NE|E|SE|S|SW|W|NW)';
const PHENOMENA = '(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)';
const DESCRIPTOR = '(?:MI|BC|PR|DR|BL|SH|TS|FZ)';

/** Groups that read as written, by field. The first match wins. */
const EXACT: readonly (readonly [string, RegExp])[] = [
  ['vis', /^\/{4}$/],
  ['temp', /^\/{5}$/],
  ['cloud', /^\/{6,9}(?:CB|TCU)?$/],
  ['qnh', /^[QA](?:\d{4}|\/{4})$/],
  ['wx', /^(?:\/\/|NSW)$/],
  ['wind', /^(?:\d{3}|VRB|\/{3})(?:P?\d{2,3}|\/\/)(?:GP?\d{2,3})?(?:KT|MPS)$/],
  ['vis', /^(?:\d{4}|CAVOK|[PM]?(?:\d )?\d+(?:\/\d+)?SM)$/],
  ['rvr', /^R\d\d[LCR]?\//],
  ['cloud', /^(?:FEW|SCT|BKN|OVC|VV)(?:\d{3}|\/{3})(?:CB|TCU|\/{3})?$/],
  ['cloud', /^(?:NSC|NCD)$/],
  ['temp', /^M?\d\d\/(?:M?\d\d|\/\/)$/],
  ['recent', /^RE[A-Z]{2,}$/],
  ['wx', new RegExp(`^(?:[+-]|VC)?(?:${DESCRIPTOR}${PHENOMENA}*|${PHENOMENA}+)$`)],
];

/** Groups with a mistake go to the field they were meant for, if it is empty. */
const NEAR: readonly (readonly [string, RegExp])[] = [
  ['wind', /^[\dA-Z/]*\d(?:KT|MPS)$/],
  ['qnh', /^[QA]\d+$/],
  ['cloud', /^(?:FEW|SCT|BKN|OVC)/],
  ['temp', /^M?\d+\/M?\d+$/],
  ['vis', /^\d{3,5}$/],
];

/** Second words of a group: `080V120` after the wind, `2000NE` after the visibility. */
const SECOND: Record<string, RegExp | undefined> = {
  recent: /^RE[A-Z]{2,}$/,
  wind: /^\d{3}V\d{3}$/,
  vis: new RegExp(`^\\d{4}${COMPASS}$`),
};

/** Most boxes of a group that can repeat. */
export const REPEAT_LIMIT: Record<string, number> = { wx: 3, cloud: 6, rvr: 4 };

/**
 * Field of one coded group, or null when no field fits.
 * @param text - Group
 * @param isTaken - Whether a field that holds one group already has a value
 * @example
 * // fieldNameOf('10012KT', () => false); // 'wind'
 */
export function fieldNameOf(
  text: string,
  isTaken: (name: string) => boolean,
): string | null {
  const free = (name: string) => name in REPEAT_LIMIT || !isTaken(name);
  const exact = EXACT.find(([, pattern]) => pattern.test(text));
  if (exact) {
    return free(exact[0]) ? exact[0] : null;
  }
  return NEAR.find(([name, pattern]) => pattern.test(text) && free(name))?.[0] ?? null;
}

/**
 * Whether a group continues the group before it.
 * @example
 * // continues('wind', '080V120'); // true
 */
export function continues(name: string, text: string): boolean {
  return SECOND[name]?.test(text) ?? false;
}
