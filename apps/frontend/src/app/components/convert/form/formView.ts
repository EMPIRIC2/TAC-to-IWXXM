/**
 * What every part of the report form reads: the control, the answers of the
 * service, and the units in use.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { FieldChecks } from '@/hooks/useFieldChecks';
import type { TacFormControl } from '@/hooks/useTacForm';
import {
  FIELD_INFO,
  FORM_COPY,
  UNIT_EXAMPLES,
  wasText,
  type FieldInfo,
} from '@/utils/convertFormCopy';
import { unitsOf } from '@/utils/tacForm/actions';
import { parseTac } from '@/utils/tacForm/parse';
import { statusOf, type FieldStatus } from '@/utils/tacForm/status';
import type { TacField, TacForm } from '@/utils/tacForm/types';
import { fieldOf, pathOf, repeated } from '@/utils/tacForm/types';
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
  return FIELD_INFO[pathOf(id).name] as FieldInfo;
}

/**
 * Label of a field: `Cloud 2` when there is more than one box.
 * @example
 * // labelOf('cloud#1', 3); // 'Cloud 2'
 */
export function labelOf(id: string, boxes: number): string {
  const { index } = pathOf(id);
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

/**
 * Words or mark of a group. A station without a name in the answer is shown
 * as a location indicator.
 * @example
 * // groupStatus(view, field)?.level;
 */
export function groupStatus(view: FormView, field: TacField): FieldStatus | null {
  const status = statusOf(view.checks.answers, spanOf(view.control.form, field));
  const isPlain = status?.level === 'ok' && status.text === `Station ${field.text}`;
  return isPlain ? { level: 'ok', text: FORM_COPY.locationIndicator } : status;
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
