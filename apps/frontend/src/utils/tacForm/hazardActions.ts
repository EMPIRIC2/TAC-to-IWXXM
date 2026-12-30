/**
 * What the hazard, the forecast steps and the map do to the report text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { HAZARD_COPY, stepRemoved } from '../convertHazardCopy';
import { formOf, typeValue, UNDO_TARGET, withEdit, withText } from './actions';
import type { FormState } from './actions';
import { removeGroups, replaceGroup } from './edit';
import { foreignTo } from './hazard';
import { hoursOf } from './labels';
import { fieldOf } from './types';

/**
 * Write another hazard. Groups that only the old hazard has go, with one step
 * of undo.
 * @param state - Form state
 * @param code - Hazard, from the list or typed
 * @example
 * // changeHazard(state, 'SEV TURB').tac;
 */
export function changeHazard(state: FormState, code: string): FormState {
  const form = formOf(state);
  const lost = foreignTo(code).filter((id) => fieldOf(form, id));
  let next = withText(state, removeGroups(form, lost), {});
  next = typeValue(next, 'phen', code);
  if (code === 'TC' && !fieldOf(formOf(next), 'CB')) {
    next = withEdit(next, 'CB', replaceGroup(next.type, formOf(next), 'CB', 'CB'));
  }
  if (lost.every((id) => id === 'CB')) {
    return next;
  }
  const label = HAZARD_COPY.detailsRemoved;
  return {
    ...next,
    undo: { before: state.tac, after: next.tac, label, focus: 'phen' },
  };
}

/**
 * Show the fields of a forecast step.
 * @example
 * // openStep(state, 'FCST PSN +12 HR').target; // 'FCST PSN +12 HR'
 */
export function openStep(state: FormState, label: string): FormState {
  return { ...state, open: [...state.open, label], undo: null, target: label };
}

/**
 * Take a forecast step out of the report, with one step of undo.
 * @param state - Form state
 * @param labels - Labels of the step
 * @example
 * // dropStep(state, ['FCST VA CLD +18 HR']).undo?.label;
 */
export function dropStep(state: FormState, labels: readonly string[]): FormState {
  const after = removeGroups(formOf(state), [...labels]);
  const open = state.open.filter((label) => !labels.includes(label));
  if (after === state.tac) {
    return { ...state, open };
  }
  const label = stepRemoved(hoursOf(labels[0] as string) as number);
  const focus = labels[0] as string;
  return withText(state, after, {
    open,
    undo: { before: state.tac, after, label, focus },
    target: UNDO_TARGET,
  });
}
