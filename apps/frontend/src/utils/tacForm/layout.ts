/**
 * Which fields the form shows, and in which lines.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { REPEAT_LIMIT } from './groups';
import { extrasOf } from './hazard';
import type { FormReportType, TacForm } from './types';
import { fieldOf, pathOf, repeated } from './types';
import { missingText, type TacUnits } from './units';

/**
 * Fields that the operator opened or took out.
 * @example
 * // const choices: FormChoices = { open: ['rmk'], hidden: ['wx'] };
 */
export interface FormChoices {
  /** Empty fields to show. */
  open: string[];
  /** Fields that stay away until the operator adds them again. */
  hidden: string[];
}

/**
 * Lines of fields, and the fields that can be added.
 * @example
 * // const { lines, adds }: FormLines = observationLines(form, choices);
 */
export interface FormLines {
  lines: string[][];
  adds: string[];
}

/** Fields that start closed. */
const CLOSED = new Set(['rvr', 'recent', 'shear', 'rmk']);

/** First box of a field: `wx#0` for a group that can repeat. */
function firstBox(id: string): string {
  return pathOf(id).name in REPEAT_LIMIT ? `${id}#0` : id;
}

/** Whether a field has text in the report. */
function hasText(form: TacForm, id: string): boolean {
  return repeated(form, id).length > 0 || Boolean(fieldOf(form, id));
}

/** Boxes of a group: those with text, those just opened, and one when empty. */
function boxesOf(form: TacForm, choices: FormChoices, id: string): string[] {
  if (!(pathOf(id).name in REPEAT_LIMIT)) {
    return [id];
  }
  const isBox = (box: string) => box.startsWith(`${id}#`);
  const places = [
    0,
    ...repeated(form, id).map((field) => pathOf(field.id).index as number),
    ...choices.open.filter(isBox).map((box) => pathOf(box).index as number),
  ];
  return Array.from({ length: Math.max(...places) + 1 }, (_, n) => `${id}#${n}`);
}

/** Whether the form shows a field. */
function isShown(form: TacForm, choices: FormChoices, id: string): boolean {
  if (hasText(form, id)) {
    return true;
  }
  return CLOSED.has(pathOf(id).name)
    ? choices.open.includes(firstBox(id))
    : !choices.hidden.includes(id);
}

/** Lines without the empty ones, and the fields that are not in them. */
function linesFrom(
  form: TacForm,
  choices: FormChoices,
  groups: string[][],
  addable: string[],
): FormLines {
  const shown = (id: string) => isShown(form, choices, id);
  return {
    lines: groups
      .map((line) => line.filter(shown).flatMap((id) => boxesOf(form, choices, id)))
      .filter((line) => line.length > 0),
    adds: addable.filter((id) => !shown(id)).map(firstBox),
  };
}

/** With CAVOK a report has no weather and no cloud: only boxes with text stay. */
function skyFields(form: TacForm, prefix: string): string[] {
  const sky = [`${prefix}wx`, `${prefix}cloud`];
  return fieldOf(form, `${prefix}vis`)?.text === 'CAVOK'
    ? sky.filter((id) => hasText(form, id))
    : sky;
}

/**
 * Lines of a METAR or SPECI.
 * @param form - Report as fields
 * @param choices - Fields the operator opened or took out
 * @example
 * // observationLines(form, { open: [], hidden: [] }).adds; // ['rvr#0', 'recent']
 */
export function observationLines(form: TacForm, choices: FormChoices): FormLines {
  if (fieldOf(form, 'NIL')) {
    return linesFrom(form, choices, [['station', 'time']], []);
  }
  const sky = skyFields(form, '');
  return linesFrom(
    form,
    choices,
    [
      ['station', 'time', 'wind', 'vis'],
      ['rvr'],
      sky,
      ['temp', 'qnh', 'recent', 'shear', 'trend', 'rmk'],
    ],
    ['rvr', ...sky.filter((id) => id === 'wx'), 'recent', 'shear', 'trend', 'rmk'],
  );
}

/**
 * Lines of the base forecast (row -1) or of one change group.
 * @param form - TAF as fields
 * @param choices - Fields the operator opened or took out
 * @param row - Place of the change group
 * @example
 * // forecastLines(form, choices, 0).lines[0]; // ['0.kind', '0.period', '0.wind', '0.vis']
 */
export function forecastLines(
  form: TacForm,
  choices: FormChoices,
  row: number,
): FormLines {
  const prefix = row < 0 ? '' : `${row}.`;
  const heading = row < 0 ? [] : [`${prefix}kind`, `${prefix}period`];
  const main = [`${prefix}wind`, `${prefix}vis`];
  const sky = skyFields(form, prefix);
  return linesFrom(form, choices, [[...heading, ...main], sky], [...main, ...sky]);
}

/**
 * Lines of a SIGMET or AIRMET: its heading, the hazard, and the details.
 * @param form - Report as fields
 * @param choices - Fields the operator opened or took out
 * @example
 * // hazardLines(form, choices).lines[1]; // ['fir', 'phen', 'stat', 'at']
 */
export function hazardLines(form: TacForm, choices: FormChoices): FormLines {
  const hazard = fieldOf(form, 'phen')?.text.replace(/\s+/g, ' ') ?? '';
  return linesFrom(
    form,
    choices,
    [
      ['unit', 'seq', 'sval', 'mwo'],
      ['fir', 'phen', ...extrasOf(hazard), 'stat', 'at'],
      ['lev', 'mov', 'chg'],
    ],
    ['at', 'lev', 'mov'],
  );
}

/** Fields of each type that can only be taken out. */
const REMOVABLE: Record<string, readonly string[] | undefined> = {
  SIGMET: ['at', 'lev', 'mov'],
  AIRMET: ['at', 'lev', 'mov'],
  VAA: [],
  TCA: [],
  SWXA: [],
  VONA: [],
};

/** What a field of a METAR or SPECI offers when it is not needed. */
function observationDrop(name: string): 'remove' | 'missing' | null {
  const units: TacUnits = { wind: 'KT', vis: 'M', qnh: 'Q' };
  if (missingText(name, units)) {
    return 'missing';
  }
  return ['wx', 'trend'].includes(name) || CLOSED.has(name) ? 'remove' : null;
}

/**
 * What a field offers when it is not needed: take it out, or write it as not
 * available when a report must have it.
 * @param type - Report type
 * @param form - Report as fields
 * @param id - Field
 * @example
 * // dropKind('METAR', form, 'wind'); // 'missing'
 */
export function dropKind(
  type: FormReportType,
  form: TacForm,
  id: string,
): 'remove' | 'missing' | null {
  const { row, name, index } = pathOf(id);
  const removable = REMOVABLE[type];
  if (removable) {
    return removable.includes(name) ? 'remove' : null;
  }
  if (index !== null && repeated(form, id.replace(/#\d+$/, '')).length > 1) {
    return 'remove';
  }
  if (type === 'TAF') {
    const inChange = row !== null && ['wind', 'vis', 'cloud'].includes(name);
    return inChange || name === 'wx' ? 'remove' : null;
  }
  return observationDrop(name);
}

/**
 * Next empty box of a group that can repeat, or null at its limit.
 * @param form - Report as fields
 * @param id - Box in use
 * @example
 * // nextBox(form, 'cloud#1'); // 'cloud#2'
 */
export function nextBox(form: TacForm, id: string): string | null {
  const { name, index } = pathOf(id);
  const base = id.replace(/#\d+$/, '');
  const count = repeated(form, base).length;
  const isRoom = count > 0 && count < (REPEAT_LIMIT[name] as number);
  return index !== null && isRoom ? `${base}#${count}` : null;
}
