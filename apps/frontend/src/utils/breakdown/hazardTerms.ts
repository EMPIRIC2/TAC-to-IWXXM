/**
 * Plain words for the weather hazards of SIGMET and AIRMET.
 * [Corpus: fr FR-108] [Corpus: domain]
 */

/** How the hazard occurs: word in a sentence, meaning of the code. */
export const QUALIFIERS: Record<string, [string, string]> = {
  OBSC: ['Obscured', 'Hidden by haze, smoke or darkness'],
  EMBD: ['Embedded', 'Embedded in cloud layers'],
  FRQ: ['Frequent', 'Little or no space between them'],
  SQL: ['Squall line of', 'Along a line'],
  ISOL: ['Isolated', 'Isolated'],
  OCNL: ['Occasional', 'Occasional'],
  SEV: ['Severe', 'Severe'],
  MOD: ['Moderate', 'Moderate'],
  HVY: ['Heavy', 'Heavy'],
};

/** What the hazard is. */
export const HAZARDS: Record<string, string> = {
  TSGR: 'thunderstorms with hail',
  TS: 'thunderstorms',
  CB: 'cumulonimbus',
  TCU: 'towering cumulus',
  TURB: 'turbulence',
  ICE: 'icing',
  MTW: 'mountain waves',
  DS: 'duststorm',
  SS: 'sandstorm',
};

/** Change in strength: words, meaning, IWXXM code. */
export const STRENGTH_CHANGES: Record<string, [string, string, string]> = {
  NC: ['No change in intensity', 'No change', 'NO_CHANGE'],
  INTSF: ['Getting stronger', 'Intensifying', 'INTENSIFY'],
  WKN: ['Getting weaker', 'Weakening', 'WEAKEN'],
};

const SIDES: Record<number, string> = {
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
};

/**
 * Number of sides in words.
 * @example
 * // sidesWord(4); // 'four'
 */
export const sidesWord = (sides: number) => SIDES[sides] ?? String(sides);
