/**
 * Shape checks for the stored work store, so an old or damaged snapshot in
 * session storage drops the bad reports instead of breaking the pages.
 * [Corpus: fr FR-085 FR-087] (adversarial ADV-FE-02)
 */
import type { ConvertOptions, WorkReport } from '@/models/workReport';
import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isNum = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const textOrNull = (value: unknown) => value === null || isText(value);

const NOTE_LEVELS = new Set(['error', 'warning', 'info']);
const STEP_STATES = new Set(['done', 'passed', 'working', 'todo', 'failed', 'skipped']);
const VALIDATION_STATES = new Set(['not-run', 'passed', 'failed']);

const isNote = (value: unknown) =>
  isRow(value) &&
  isText(value.code) &&
  isText(value.message) &&
  NOTE_LEVELS.has(value.level as string);

const isGroup = (value: unknown) =>
  isRow(value) &&
  isNum(value.start) &&
  isNum(value.end) &&
  isText(value.tac) &&
  isText(value.words);

const isStop = (value: unknown) =>
  value === null ||
  (isRow(value) &&
    isText(value.message) &&
    isText(value.token) &&
    isNum(value.start) &&
    isNum(value.end));

const isValidation = (value: unknown) =>
  isRow(value) &&
  VALIDATION_STATES.has(value.state as string) &&
  STEP_STATES.has(value.xsd as string) &&
  STEP_STATES.has(value.schematron as string) &&
  Array.isArray(value.messages) &&
  value.messages.every(isText);

const hasTexts = (value: Row) =>
  ['id', 'tac', 'product', 'source', 'outputName', 'createdAt'].every((key) =>
    isText(value[key]),
  );

const hasNullables = (value: Row) =>
  ['sessionId', 'xml', 'failure', 'semanticProfile'].every((key) =>
    textOrNull(value[key]),
  );

const hasLists = (value: Row) =>
  Array.isArray(value.notes) &&
  value.notes.every(isNote) &&
  Array.isArray(value.groups) &&
  value.groups.every(isGroup);

/**
 * True when a stored value has every field the pages read from a report.
 * @example
 * // isWorkReport(null); // false
 */
export function isWorkReport(value: unknown): value is WorkReport {
  return (
    isRow(value) &&
    hasTexts(value) &&
    (value.outcome === 'converted' || value.outcome === 'failed') &&
    hasNullables(value) &&
    hasLists(value) &&
    isStop(value.stop) &&
    isValidation(value.validation)
  );
}

/**
 * Stored report options; each field of the wrong type falls back to its default.
 * @example
 * // cleanOptions({ product: 12 }).product; // 'auto'
 */
export function cleanOptions(value: unknown): ConvertOptions {
  const row = isRow(value) ? value : {};
  const pick = <K extends keyof ConvertOptions>(key: K, ok: (v: unknown) => boolean) =>
    ok(row[key]) ? (row[key] as ConvertOptions[K]) : DEFAULT_CONVERT_OPTIONS[key];
  const isBool = (v: unknown) => typeof v === 'boolean';
  return {
    product: pick('product', isText),
    outputName: pick('outputName', isText),
    keepRemarks: pick('keepRemarks', isBool),
    multiple: pick('multiple', isBool),
  };
}
