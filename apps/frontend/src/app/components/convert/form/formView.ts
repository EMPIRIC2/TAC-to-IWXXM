/**
 * What every part of the report form reads: the control, the answers of the
 * service, and the units in use.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { FieldChecks } from '@/hooks/useFieldChecks';
import type { TacFormControl } from '@/hooks/useTacForm';
import type { Choice } from '../../workpages/ChoiceField';
import {
  FORM_COPY,
  UNIT_EXAMPLES,
  wasText,
  type FieldInfo,
} from '@/utils/convertFormCopy';
import { cornerCount, fieldInfo, HAZARD_COPY } from '@/utils/convertHazardCopy';
import { unitsOf } from '@/utils/tacForm/actions';
import { areaStatus } from '@/utils/tacForm/corners';
import { parseTac } from '@/utils/tacForm/parse';
import { statusOf, type FieldStatus } from '@/utils/tacForm/status';
import type { FormReportType, TacField, TacForm } from '@/utils/tacForm/types';
import {
  fieldOf,
  isHazardType,
  isLabelType,
  pathOf,
  repeated,
} from '@/utils/tacForm/types';
import { hasUnit, type TacUnits } from '@/utils/tacForm/units';

/**
 * Data of the form parts.
 * @example
 * // const view = { control, checks };
 */
export interface FormView {
  control: TacFormControl;
  checks: FieldChecks;
}

/**
 * Name, sample, help and examples of a field.
 * @example
 * // infoOf('0.wind').label; // 'Wind'
 */
export function infoOf(id: string): FieldInfo {
  return fieldInfo(pathOf(id).name);
}

/**
 * Label of a field: `Cloud 2` when there is more than one box.
 * @example
 * // labelOf('cloud#1', 3); // 'Cloud 2'
 */
export function labelOf(id: string, boxes: number): string {
  const { index, name } = pathOf(id);
  if (name === 'kind') {
    return FORM_COPY.change;
  }
  const { label } = infoOf(id);
  return index !== null && boxes > 1 ? `${label} ${index + 1}` : label;
}

/**
 * Examples of a field in the unit in use.
 * @example
 * // examplesOf(view, 'wind');
 */
export function examplesOf(view: FormView, id: string): readonly string[] {
  const { name, row } = pathOf(id);
  if (name === 'period' && fieldOf(view.control.form, `${row}.kind`)?.text === 'FM') {
    return UNIT_EXAMPLES.FM as readonly string[];
  }
  const units: TacUnits = unitsOf(view.control.state);
  const unit = hasUnit(name) ? units[name] : '';
  return UNIT_EXAMPLES[unit] ?? infoOf(id).examples;
}

/**
 * Sample in an empty field.
 * @example
 * // sampleOf(view, '0.wind'); // 'no change'
 */
export function sampleOf(view: FormView, id: string): string {
  const { name, row } = pathOf(id);
  if (row !== null && name !== 'period') {
    return FORM_COPY.noChange;
  }
  const examples = examplesOf(view, id);
  return examples === infoOf(id).examples ? infoOf(id).sample : (examples[0] as string);
}

/**
 * Place of a group in the text. The time of an `FM` group has no space before
 * it, so both are one group.
 * @example
 * // spanOf(form, period); // the place of `FM250000`
 */
export function spanOf(form: TacForm, field: TacField): { start: number; end: number } {
  const { row, name } = pathOf(field.id);
  const kind = name === 'period' ? fieldOf(form, `${row}.kind`) : undefined;
  return {
    start: kind?.end === field.start ? kind.start : field.groupStart,
    end: field.groupEnd,
  };
}

const ONE_POSITION =
  /\d+ degrees \d+ minutes (?:north|south) \d+ degrees \d+ minutes (?:east|west)/;
const POSITIONS = new RegExp(
  `${ONE_POSITION.source}(?: - ${ONE_POSITION.source}){2,}`,
  'g',
);

/** Words of a line with a label: without the label, and corners as a number. */
function lineWords(text: string): string {
  return text
    .replace(/^[^:]*: /, '')
    .replace(POSITIONS, (all) => cornerCount(all.split(' - ').length));
}

/** Words that the service gives, as the form shows them. */
function plainWords(type: FormReportType, field: TacField, text: string): string {
  if (field.id === 'fir') {
    return HAZARD_COPY.region;
  }
  if (field.id === 'extent') {
    // Of `WI 250NM OF TC CENTRE` only the distance needs words.
    return text.split('; ').find((part) => /\d/.test(part)) ?? text;
  }
  if (isLabelType(type)) {
    const words = lineWords(text);
    // The name of a centre is its own words.
    return words === field.text.replace(/\s+/g, ' ') ? '' : words;
  }
  return text === `Station ${field.text}` ? FORM_COPY.locationIndicator : text;
}

/**
 * Words or mark of a group, from the service. For an area it also says how
 * many corners there are.
 * @example
 * // groupStatus(view, field)?.level;
 */
export function groupStatus(view: FormView, field: TacField): FieldStatus | null {
  const { type } = view.control.state;
  const span = spanOf(view.control.form, field);
  // The words of `AT` and `MOV` say nothing about the value.
  const hasOwnWord = isHazardType(type) && field.id !== 'mwo';
  const status = statusOf(view.checks.answers, span, hasOwnWord ? field : span);
  if (status && status.level !== 'ok') {
    return status;
  }
  if (field.id === 'area') {
    return areaStatus(field.text);
  }
  return status && { level: 'ok', text: plainWords(type, field, status.text) };
}

/**
 * Words or mark of a field with a value list: a finding of the service, else
 * the words of the list.
 * @param view - Form data
 * @param field - Field
 * @param choices - Official values
 * @example
 * // listStatus(view, field, [{ code: 'NC', words: 'No change' }])?.text;
 */
export function listStatus(
  view: FormView,
  field: TacField,
  choices: readonly Choice[],
): FieldStatus | null {
  const status = groupStatus(view, field);
  const value = field.text.replace(/\s+/g, ' ');
  const words = choices.find((choice) => choice.code === value)?.words;
  return words && (!status || status.level === 'ok')
    ? { level: 'ok', text: words }
    : status;
}

/**
 * Value before the last change of unit, like `(was 10012KT)`.
 * @example
 * // wasOf(view, 'wind');
 */
export function wasOf(view: FormView, id: string): string {
  const { was, tac, type } = view.control.state;
  if (was?.after !== tac || was.name !== pathOf(id).name) {
    return '';
  }
  const old = fieldOf(parseTac(type, was.before), id)?.text;
  return old && old !== fieldOf(view.control.form, id)?.text ? wasText(old) : '';
}

/**
 * Number of boxes of a repeated group.
 * @example
 * // boxCount(view, 'cloud#0'); // 2
 */
export function boxCount(view: FormView, id: string): number {
  const base = id.replace(/#\d+$/, '');
  const { form, state } = view.control;
  const opened = state.open.filter(
    (box) => box.startsWith(`${base}#`) && !fieldOf(form, box),
  );
  return repeated(form, base).length + opened.length;
}

/**
 * Class of a field for its mark and focus.
 * @example
 * // fieldClass('error', false); // 'tf-field tf-field--error'
 */
export function fieldClass(
  level: FieldStatus['level'] | undefined,
  isChosen: boolean,
): string {
  const mark = level === 'error' || level === 'warning' ? `tf-field--${level}` : '';
  return ['tf-field', mark, isChosen ? 'tf-field--chosen' : '']
    .filter(Boolean)
    .join(' ');
}

const FIXED = new Set(['type', 'COR', 'AMD', 'AUTO', 'NIL', 'CB', '']);

/**
 * Whether a group only shows a fixed word, so it has no field to edit.
 * @example
 * // isFixedWord('AUTO'); // true
 */
export function isFixedWord(name: string): boolean {
  return FIXED.has(name);
}
