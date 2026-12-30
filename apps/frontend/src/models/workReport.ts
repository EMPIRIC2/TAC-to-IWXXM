/**
 * One converted (or failed) report of this session, as Convert, Results and
 * History show it.
 * [Corpus: fr FR-085 to FR-089] [Corpus: api §convert §decode-tac §validate]
 */

/**
 * Note severity as the pages group it.
 * @example
 * const level = 'warning';
 */
export type NoteLevel = 'error' | 'warning' | 'info';

/**
 * One lint or convert finding.
 * @example
 * const note = { code: 'X', message: 'Check the wind group.', level: 'warning', start: 18, end: 25 };
 */
export interface WorkNote {
  code: string;
  message: string;
  level: NoteLevel;
  /** Character span in the TAC, when the finding has one. */
  start?: number;
  end?: number;
}

/**
 * One decoded group: TAC text, plain words and the IWXXM element.
 * @example
 * const group = { id: 0, start: 0, end: 5, tac: 'METAR', words: 'Routine report', element: null, fragment: null };
 */
export interface DecodedGroup {
  id: number;
  start: number;
  end: number;
  tac: string;
  words: string;
  element: string | null;
  fragment: string | null;
  /** The decoder could not read this group. */
  undecoded?: boolean;
}

/**
 * Where a failed convert stopped (API `stopped_at`).
 * @example
 * // report.stop?.token; // '1118Z'
 */
export interface StopPoint {
  code: string | null;
  message: string;
  groupIndex: number;
  groupCount: number;
  groupRole: string;
  token: string;
  start: number;
  end: number;
  fixHint: string;
  uncheckedGroups: number;
}

/**
 * State of one validation step.
 * @example
 * const state = 'todo';
 */
export type StepState = 'done' | 'passed' | 'working' | 'todo' | 'failed' | 'skipped';

/**
 * XSD and Schematron results after Validate IWXXM.
 * @example
 * const result = { state: 'passed', xsd: 'passed', schematron: 'passed', messages: [] };
 */
export interface ValidationResult {
  state: 'not-run' | 'passed' | 'failed';
  xsd: StepState;
  schematron: StepState;
  /** Messages of failed validation findings. */
  messages: string[];
  /** Schematron rules the server could not evaluate. Absent on older saved reports. */
  unchecked?: number;
}

/**
 * Overall result of one report.
 * @example
 * const outcome = 'converted';
 */
export type ReportOutcome = 'converted' | 'failed';

/**
 * One report of this session.
 * @example
 * // const report: WorkReport = sampleReport('r1');
 */
export interface WorkReport {
  id: string;
  /** History session id, when the report is saved to History. */
  sessionId: string | null;
  tac: string;
  product: string;
  /** Where the report came from: pasted text or a file name. */
  source: string;
  /** Output file name without extension. */
  outputName: string;
  outcome: ReportOutcome;
  xml: string | null;
  /** False when part of the TAC is not in the IWXXM. Absent on older saved reports. */
  complete?: boolean;
  /** Whether the remarks were asked for in the file. Absent on older saved reports. */
  keepRemarks?: boolean;
  notes: WorkNote[];
  groups: DecodedGroup[];
  stop: StopPoint | null;
  /** Failure message when the convert failed without a stop point. */
  failure: string | null;
  validation: ValidationResult;
  createdAt: string;
}

/**
 * Report options from the Options drawer.
 * @example
 * const options = { product: 'auto', outputName: '' };
 */
export interface ConvertOptions {
  /** `auto` or a product id. */
  product: string;
  outputName: string;
}

/** Ways to enter a report. */
export const ENTRY_MODES = ['text', 'form', 'guided'] as const;

/**
 * Way to enter a report.
 * @example
 * // const mode: EntryMode = 'form';
 */
export type EntryMode = (typeof ENTRY_MODES)[number];

/** Products the Report type select offers. */
export const REPORT_TYPES = [
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
] as const;

/** Default report options. */
export const DEFAULT_CONVERT_OPTIONS: ConvertOptions = {
  product: 'auto',
  outputName: '',
};

/** Validation before Validate IWXXM runs. */
export const VALIDATION_NOT_RUN: ValidationResult = {
  state: 'not-run',
  xsd: 'todo',
  schematron: 'todo',
  messages: [],
};
