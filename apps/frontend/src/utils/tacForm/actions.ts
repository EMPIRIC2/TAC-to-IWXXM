/**
 * What each control of the report form does to the report text. Every action
 * takes the state and gives a new one; nothing is stored outside the text but
 * the fields that are open and one step of undo.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { FORM_COPY, removedText, type MARK_WORDS } from '../convertFormCopy';
import { fieldInfo } from '../convertHazardCopy';
import { addChange, CHANGE_KINDS, removeChange, setKind } from './changes';
import { moverOf } from './diff';
import { cleanValue, removeGroups, replaceGroup, type TacEdit } from './edit';
import { REPEAT_LIMIT } from './groups';
import { dropKind, type FormChoices } from './layout';
import { parseTac } from './parse';
import type { FormReportType, TacForm, TacPin } from './types';
import { fieldOf, pathOf, repeated } from './types';
import {
  completed,
  inUnit,
  isMissing,
  missingText,
  unitOf,
  type TacUnits,
  type UnitField,
} from './units';

/**
 * One step back: it is offered while the text is still `after`.
 * @example
 * // const step: UndoStep = { before: 'METAR BR=', after: 'METAR=', label: 'Weather removed', focus: 'wx#0' };
 */
export interface UndoStep {
  before: string;
  after: string;
  /** Words like `Weather removed`; empty when the button says enough. */
  label: string;
  /** Field to go back to. */
  focus: string | null;
}

/**
 * State of the form for one report text.
 * @example
 * // startState('METAR', 'METAR TTPP=');
 */
export interface FormState extends FormChoices {
  type: FormReportType;
  tac: string;
  pins: TacPin[];
  /** Units for empty fields. */
  units: TacUnits;
  undo: UndoStep | null;
  /** Text before the last change of unit. */
  was: { name: UnitField; before: string; after: string } | null;
  /** Field to move to after this change. */
  target: string | null;
}

/** Target of a removal: its Undo button. */
export const UNDO_TARGET = 'undo';

const UNITS: TacUnits = { wind: 'KT', vis: 'M', qnh: 'Q' };

/**
 * State of a report that comes from outside the form.
 * @param type - Report type
 * @param tac - Report text
 * @param units - Units for empty fields
 * @example
 * // startState('TAF', '');
 */
export function startState(
  type: FormReportType,
  tac: string,
  units: TacUnits = UNITS,
): FormState {
  return {
    type,
    tac,
    units,
    pins: [],
    open: [],
    hidden: [],
    undo: null,
    was: null,
    target: null,
  };
}

/**
 * The report of a state, read as fields.
 * @example
 * // formOf(startState('METAR', 'METAR TTPP=')).fields.length; // 2
 */
export function formOf(state: FormState): TacForm {
  return parseTac(state.type, state.tac, state.pins);
}

/**
 * Put a new text in the state; held places move with the text around them.
 * @param state - Form state
 * @param tac - New text
 * @param patch - Other parts of the state
 * @example
 * // withText(state, 'METAR TTPP=', { target: 'station' });
 */
export function withText(
  state: FormState,
  tac: string,
  patch: Partial<FormState>,
): FormState {
  const move = moverOf(state.tac, tac);
  const pins = state.pins.flatMap((pin) => {
    const place = pin.start === pin.end ? null : move(pin);
    return place ? [{ id: pin.id, ...place }] : [];
  });
  return { ...state, tac, pins, target: null, undo: null, was: null, ...patch };
}

/**
 * Put a changed field in the state and hold its place.
 * @example
 * // withEdit(state, 'wind', replaceGroup('METAR', form, 'wind', '18015KT'));
 */
export function withEdit(state: FormState, id: string, edit: TacEdit): FormState {
  const next = withText(state, edit.tac, {});
  const others = next.pins.filter((pin) => pin.id !== id);
  return { ...next, pins: [...others, { id, start: edit.start, end: edit.end }] };
}

/** With CAVOK the weather and the cloud of the same part go. */
function withoutSky(state: FormState, id: string): FormState {
  const { row } = pathOf(id);
  const prefix = row === null ? '' : `${row}.`;
  const form = formOf(state);
  const sky = ['wx', 'cloud'].flatMap((name) => repeated(form, prefix + name));
  if (fieldOf(form, id)?.text !== 'CAVOK' || sky.length === 0) {
    return state;
  }
  const after = removeGroups(
    form,
    sky.map((field) => field.id),
  );
  const undo = { before: state.tac, after, label: FORM_COPY.skyRemoved, focus: null };
  return withText(state, after, { undo });
}

/** Write several groups that were typed or pasted in one box. */
function setBoxes(state: FormState, id: string, words: string[]): FormState {
  const { name, index } = pathOf(id);
  const base = id.replace(/#\d+$/, '');
  const limit = REPEAT_LIMIT[name] as number;
  const count = repeated(formOf(state), base).length;
  let next = state;
  words.forEach((word, offset) => {
    const box = `${base}#${(index as number) + offset}`;
    const edit = replaceGroup(next.type, formOf(next), box, word);
    next = word === '' ? next : withEdit(next, box, edit);
  });
  const last = Math.min((index as number) + words.length - 1, limit - 1);
  const target = `${base}#${last}`;
  return last < count
    ? { ...next, target }
    : { ...next, open: [...next.open, target], target };
}

/**
 * Write what the operator types in a field.
 * @param state - Form state
 * @param id - Field
 * @param value - Text of the input
 * @example
 * // typeValue(state, 'wind', '18015KT').tac;
 */
export function typeValue(state: FormState, id: string, value: string): FormState {
  const { name } = pathOf(id);
  const words = value
    .toUpperCase()
    .trimStart()
    .split(/[\s=]+/);
  if (name in REPEAT_LIMIT && words.length > 1) {
    return setBoxes(state, id, words);
  }
  const edit = replaceGroup(
    state.type,
    formOf(state),
    id,
    cleanValue(id, value, state.type),
  );
  return withoutSky(withEdit(state, id, edit), id);
}

/**
 * Finish a field when the operator leaves it: complete bare digits that were
 * typed, and close an empty extra box. A field that is only visited stays.
 * @param state - Form state
 * @param id - Field
 * @example
 * // leaveField(state, 'qnh').tac;
 */
export function leaveField(state: FormState, id: string): FormState {
  const text = fieldOf(formOf(state), id)?.text ?? '';
  if (text === '') {
    const isExtra = (pathOf(id).index ?? 0) > 0;
    return {
      ...state,
      pins: state.pins.filter((pin) => pin.id !== id),
      open: isExtra ? state.open.filter((box) => box !== id) : state.open,
    };
  }
  const isTyped = state.pins.some((pin) => pin.id === id);
  const done = isTyped ? completed(id, text, unitsOf(state)) : text;
  if (done === text) {
    return state;
  }
  return withEdit(state, id, replaceGroup(state.type, formOf(state), id, done));
}

/**
 * Units in use: those of the report, else those chosen for empty fields.
 * @example
 * // unitsOf(startState('METAR', '')).wind; // 'KT'
 */
export function unitsOf(state: FormState): TacUnits {
  const { fields } = formOf(state);
  const used = (name: UnitField) =>
    fields
      .filter((field) => pathOf(field.id).name === name)
      .map((field) => unitOf(name, field.text))
      .find(Boolean) ?? state.units[name];
  return { wind: used('wind'), vis: used('vis'), qnh: used('qnh') } as TacUnits;
}

/**
 * Write a field in its other unit, in the whole report. Going back gives the
 * same text as before.
 * @param state - Form state
 * @param name - Field with a unit
 * @param unit - Unit to write
 * @example
 * // setUnit(state, 'wind', 'MPS').tac;
 */
export function setUnit(state: FormState, name: UnitField, unit: string): FormState {
  const units = { ...unitsOf(state), [name]: unit };
  if (state.was?.after === state.tac && state.was.name === name) {
    return { ...withText(state, state.was.before, {}), units };
  }
  const form = formOf(state);
  const lost: string[] = [];
  const tac = form.fields
    .filter((field) => pathOf(field.id).name === name)
    .reverse()
    .reduce((text, field) => {
      const next = inUnit(name, field.text, unit);
      if (next === null) {
        lost.push(field.id);
      }
      return text.slice(0, field.start) + (next ?? field.text) + text.slice(field.end);
    }, form.tac);
  const after = lost.length > 0 ? removeGroups(parseTac(state.type, tac), lost) : tac;
  return {
    ...withText(state, after, { was: { name, before: state.tac, after } }),
    units,
  };
}

/** Undo step that fits the text now. */
function undoOf(state: FormState): UndoStep | null {
  return state.undo?.after === state.tac ? state.undo : null;
}

/**
 * Take the last removal back.
 * @example
 * // undo(state).tac;
 */
export function undo(state: FormState): FormState {
  const step = undoOf(state);
  if (!step) {
    return state;
  }
  const base = step.focus?.replace(/#\d+$/, '');
  const hidden = state.hidden.filter((name) => name !== base);
  return withText(state, step.before, { target: step.focus, hidden });
}

/**
 * Write a required group as not available, or take the mark off again.
 * @param state - Form state
 * @param id - Field
 */
function toggleMissing(state: FormState, id: string): FormState {
  const form = formOf(state);
  const now = fieldOf(form, id)?.text ?? '';
  if (isMissing(now)) {
    return undoOf(state)
      ? undo(state)
      : withText(state, removeGroups(form, [id]), { target: id });
  }
  const text = missingText(pathOf(id).name, unitsOf(state)) as string;
  const after = replaceGroup(state.type, form, id, text).tac;
  const step = { before: state.tac, after, label: '', focus: id };
  return withText(state, after, { undo: step, target: id });
}

/** Name of a field as its label shows it: `Cloud 2` when there are more. */
function numbered(form: TacForm, id: string): string {
  const { name, index } = pathOf(id);
  const { label } = fieldInfo(name);
  const count = repeated(form, id.replace(/#\d+$/, '')).length;
  return count > 1 && index !== null ? `${label} ${index + 1}` : label;
}

/**
 * Take a field out of the report, or write it as not available.
 * @param state - Form state
 * @param id - Field
 * @example
 * // dropField(state, 'wx#0').undo?.label; // 'Weather removed'
 */
export function dropField(state: FormState, id: string): FormState {
  const form = formOf(state);
  const kind = dropKind(state.type, form, id);
  if (kind !== 'remove') {
    return kind === 'missing' ? toggleMissing(state, id) : state;
  }
  const base = id.replace(/#\d+$/, '');
  const isLast = repeated(form, base).length <= 1;
  const after = removeGroups(form, [id]);
  const label = removedText(numbered(form, id));
  return withText(state, after, {
    undo: { before: state.tac, after, label, focus: id },
    open: state.open.filter((box) => box.replace(/#\d+$/, '') !== base),
    hidden: isLast ? [...state.hidden, base] : state.hidden,
    target: UNDO_TARGET,
  });
}

/**
 * Show an empty field and go to it.
 * @param state - Form state
 * @param id - First box of the field, or the next box of a group
 * @example
 * // openField(state, 'rmk').target; // 'rmk'
 */
export function openField(state: FormState, id: string): FormState {
  const base = id.replace(/#\d+$/, '');
  return {
    ...state,
    open: [...state.open, id],
    hidden: state.hidden.filter((name) => name !== base),
    undo: null,
    target: id,
  };
}

/** A missing report has only its heading. */
function headingOnly(state: FormState): FormState {
  const form = formOf(state);
  const words = ['type', 'COR', 'AMD', 'station', 'time']
    .map((id) => fieldOf(form, id)?.text)
    .filter(Boolean);
  const close = state.tac.indexOf('=');
  const after = `${words.join(' ') || state.type} NIL${close < 0 ? '=' : state.tac.slice(close)}`;
  const isEmpty = form.fields.length <= words.length && form.other.length === 0;
  const label = isEmpty ? '' : FORM_COPY.groupsRemoved;
  return withText(state, after, {
    undo: { before: state.tac, after, label, focus: null },
  });
}

/**
 * Put `COR`, `AUTO` or `NIL` in the report, or take it out.
 * @param state - Form state
 * @param word - Mark
 * @example
 * // toggleMark(state, 'COR').tac; // 'METAR COR TTPP …'
 */
export function toggleMark(state: FormState, word: keyof typeof MARK_WORDS): FormState {
  const form = formOf(state);
  if (fieldOf(form, word)) {
    return word === 'NIL' && undoOf(state)
      ? undo(state)
      : withText(state, removeGroups(form, [word]), {});
  }
  if (word === 'NIL') {
    return headingOnly(state);
  }
  return withText(state, replaceGroup(state.type, form, word, word).tac, {});
}

/**
 * Add an empty change group to a TAF and go to its period.
 * @example
 * // addGroup(state, 'TEMPO').target; // '1.period'
 */
export function addGroup(state: FormState, kind: string): FormState {
  const tac = addChange(formOf(state), kind);
  const next = withText(state, tac, {});
  const count = formOf(next).fields.filter(
    (field) => pathOf(field.id).name === 'kind',
  ).length;
  return { ...next, target: `${count - 1}.period` };
}

/**
 * Take a change group out of a TAF.
 * @example
 * // dropGroup(state, 0).tac;
 */
export function dropGroup(state: FormState, row: number): FormState {
  const form = formOf(state);
  const after = removeChange(form, row);
  const label = removedText(fieldOf(form, `${row}.kind`)?.text ?? '');
  // The changes after it get another number, so nothing stays open or held.
  return {
    ...startState(state.type, after, state.units),
    undo: { before: state.tac, after, label, focus: `${row}.period` },
    target: UNDO_TARGET,
  };
}

/**
 * Write a change group as another kind; a kind that is not known stays in its
 * field as typed.
 * @example
 * // changeKind(state, 0, 'BECMG').tac;
 */
export function changeKind(state: FormState, row: number, kind: string): FormState {
  const form = formOf(state);
  const start = fieldOf(form, `${row}.kind`)?.start;
  const next = withText(state, setKind(form, row, kind), {});
  const isKnown = (CHANGE_KINDS as readonly string[]).includes(kind);
  if (isKnown || start === undefined) {
    return next;
  }
  const pin = { id: `${row}.kind`, start, end: start + kind.length };
  return { ...next, pins: [...next.pins, pin] };
}
