/**
 * Fields of a TAC report. A field is a place in the report text, so the text
 * stays the only copy of the report.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */

/**
 * Report types with one line of coded groups.
 * @example
 * // const type: LineReportType = 'TAF';
 */
export type LineReportType = 'METAR' | 'SPECI' | 'TAF';

/**
 * Report types about a hazard in a flight information region.
 * @example
 * // const type: HazardReportType = 'SIGMET';
 */
export type HazardReportType = 'SIGMET' | 'AIRMET';

/**
 * Report types with one label for each line.
 * @example
 * // const type: LabelReportType = 'VAA';
 */
export type LabelReportType = 'VAA' | 'TCA' | 'SWXA' | 'VONA';

/**
 * Report types with a form.
 * @example
 * // const type: FormReportType = 'VONA';
 */
export type FormReportType = LineReportType | HazardReportType | LabelReportType;

/**
 * Whether a report type is about a hazard in a region.
 * @example
 * // isHazardType('SIGMET'); // true
 */
export function isHazardType(type: FormReportType): type is HazardReportType {
  return type === 'SIGMET' || type === 'AIRMET';
}

/**
 * Whether a report type has one label for each line.
 * @example
 * // isLabelType('VAA'); // true
 */
export function isLabelType(type: FormReportType): type is LabelReportType {
  return ['VAA', 'TCA', 'SWXA', 'VONA'].includes(type);
}

/**
 * How one family of reports is read and written.
 * @example
 * // const grammar: ReportGrammar = grammarOf('SIGMET');
 */
export interface ReportGrammar {
  /** First words of an empty report. */
  title: string;
  read: (tac: string, pins: TacPin[]) => TacForm;
  /** Place of a field in the order of a report. */
  rank: (id: string) => number;
  /** Place of a text without a field; without it that text has no place. */
  otherRank?: (text: string) => number;
  /** Text before and after a value that is put in the report. */
  around: (form: TacForm, id: string, value: string) => [string, string];
  /** Text that the field can hold. */
  clean: (id: string, value: string) => string;
}

/**
 * One field: `start` and `end` hold its value, `groupStart` and `groupEnd`
 * also hold a word that belongs to it, like `RMK`.
 * @example
 * // { id: 'wind', start: 19, end: 26, groupStart: 19, groupEnd: 26, text: '10012KT' }
 */
export interface TacField {
  id: string;
  start: number;
  end: number;
  groupStart: number;
  groupEnd: number;
  text: string;
}

/**
 * Place that the operator is typing in: it stays in its field, right or wrong.
 * @example
 * // { id: 'wind', start: 19, end: 22 }
 */
export interface TacPin {
  id: string;
  start: number;
  end: number;
}

/**
 * A report read as fields.
 * @example
 * // { tac: 'METAR TTPP=', fields: [], other: [] }
 */
export interface TacForm {
  tac: string;
  /** Fields and fixed words, in text order. */
  fields: TacField[];
  /** Groups that have no field; they stay in the report as typed. */
  other: TacField[];
}

/**
 * Path of a field: change group number, name, and place in a repeated group.
 * @example
 * // pathOf('1.cloud#0'); // { row: 1, name: 'cloud', index: 0 }
 */
export function pathOf(id: string): {
  row: number | null;
  name: string;
  index: number | null;
} {
  const [head, place] = id.split('#') as [string, string | undefined];
  const parts = head.split('.');
  return {
    row: parts.length > 1 ? Number(parts[0]) : null,
    name: parts.at(-1) as string,
    index: place === undefined ? null : Number(place),
  };
}

/**
 * Find a field of a report.
 * @example
 * // fieldOf(form, 'wind')?.text;
 */
export function fieldOf(form: TacForm, id: string): TacField | undefined {
  return form.fields.find((field) => field.id === id);
}

/**
 * Fields of a group that can repeat, in order.
 * @example
 * // repeated(form, 'cloud').length;
 */
export function repeated(form: TacForm, id: string): TacField[] {
  return form.fields.filter((field) => field.id.startsWith(`${id}#`));
}

/**
 * Groups without a field inside the report, without the text after it.
 * @param form - Report as fields
 * @example
 * // otherInReport(parseTac('SIGMET', tac)).length; // 0
 */
export function otherInReport(form: TacForm): TacField[] {
  const close = form.tac.indexOf('=');
  return form.other.filter((group) => close < 0 || group.start < close);
}
