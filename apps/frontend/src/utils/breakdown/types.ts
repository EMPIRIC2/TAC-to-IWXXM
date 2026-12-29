/**
 * Breakdown of one report: TAC groups, their parts, and where each part is
 * in the IWXXM file.
 * [Corpus: fr FR-108] [Corpus: ui-style §Breakdown]
 */

/**
 * Character span in the IWXXM file.
 * @example
 * const slice = { start: 10, end: 24 };
 */
export interface XmlSlice {
  start: number;
  end: number;
}

/**
 * One part of a group. The excerpt is a span, so it is always a piece of the file.
 * @example
 * const part = { tac: '29', meaning: 'Air 29 °C', xmlStart: 10, xmlEnd: 24, same: false };
 */
export interface BreakdownPart {
  /** TAC text, or empty when the part repeats the group's text. */
  tac: string;
  meaning: string;
  /** Null when the file does not hold this part. */
  xmlStart: number | null;
  xmlEnd: number | null;
  /** The excerpt is the one of the part before it. */
  same: boolean;
}

/**
 * One TAC group, or one part of the file that is not in the TAC.
 * @example
 * const group = { tac: 'NOSIG', label: '', value: 'NOSIG', words: 'No change', note: '', level: 0, parts: [] };
 */
export interface BreakdownGroup {
  tac: string;
  /** Line label of an advisory, such as `DTG`. */
  label: string;
  value: string;
  words: string;
  note: string;
  /** 1 for the groups inside a change group. */
  level: 0 | 1;
  parts: BreakdownPart[];
}

/**
 * Breakdown of one report.
 * @example
 * const result = { layout: 'cells', groups: [], extras: [] };
 */
export interface Breakdown {
  /** Short groups, long groups, or one line per label. */
  layout: 'cells' | 'wide-cells' | 'lines';
  groups: BreakdownGroup[];
  /** Parts of the file that are not in the TAC. */
  extras: BreakdownGroup[];
}

/**
 * What a rule says about a piece of TAC.
 * @example
 * const found = { words: 'End of report', parts: [] };
 */
export interface Found {
  words: string;
  note?: string;
  parts: BreakdownPart[];
  level?: 0 | 1;
}
