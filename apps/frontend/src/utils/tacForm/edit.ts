/**
 * Change one field of a report and leave every other character as it is.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { LineReportType, TacField, TacForm } from './types';
import { fieldOf, pathOf } from './types';

const HEADING = ['type', 'COR', 'AMD', 'station', 'time', 'AUTO', 'NIL', 'valid'];
const BODY = [
  'kind',
  'period',
  'wind',
  'vis',
  'rvr',
  'wx',
  'cloud',
  'temp',
  'qnh',
  'recent',
  'shear',
  'trend',
  'rmk',
];
/** Fields whose value has spaces; in the others a space ends the group. */
const PHRASES = new Set(['wind', 'vis', 'recent', 'shear', 'trend', 'rmk']);

/**
 * New text, with the place of the changed value in it.
 * @example
 * // { tac: 'METAR TTPP=', start: 6, end: 10 }
 */
export interface TacEdit {
  tac: string;
  start: number;
  end: number;
}

/** Place of a field in the order of a report. */
function rankOf(id: string): number {
  const { row, name, index } = pathOf(id);
  const heading = HEADING.indexOf(name);
  const place = heading >= 0 ? heading : 10 + BODY.indexOf(name) * 10 + (index ?? 0);
  return ((row ?? -1) + 1) * 1000 + place;
}

/**
 * Capital letters, and no white space that the field cannot hold.
 * @example
 * // cleanValue('station', 'tt pp'); // 'TTPP'
 */
export function cleanValue(id: string, value: string): string {
  const text = value
    .toUpperCase()
    .replace(/[\s=]+/g, ' ')
    .trimStart();
  return PHRASES.has(pathOf(id).name) ? text : text.replaceAll(' ', '');
}

/** Text that stands before a new value: a space, and the word of the group. */
function leadOf(form: TacForm, id: string): string {
  const { row, name } = pathOf(id);
  if (name === 'rmk') {
    return ' RMK ';
  }
  const kind = name === 'period' ? fieldOf(form, `${row}.kind`)?.text : '';
  return kind === 'FM' ? '' : ' ';
}

/** Put a group where a report of this type has it. */
function insert(form: TacForm, id: string, value: string): TacEdit {
  const before = form.fields.filter((field) => rankOf(field.id) < rankOf(id)).at(-1);
  const at = before?.groupEnd ?? 0;
  const lead = before ? leadOf(form, id) : '';
  const tail = before || form.tac === '' ? '' : ' ';
  const start = at + lead.length;
  return {
    tac: form.tac.slice(0, at) + lead + value + tail + form.tac.slice(at),
    start,
    end: start + value.length,
  };
}

/** Take a group and the white space before it out of the text. */
function cut(form: TacForm, field: TacField): TacEdit {
  const { tac } = form;
  const before = tac.slice(0, field.groupStart).trimEnd();
  const tail = tac.slice(field.groupEnd);
  return {
    tac: before + (before === '' ? tail.trimStart() : tail),
    start: before.length,
    end: before.length,
  };
}

/** A report always starts with its type and ends with an equals sign. */
function framed(type: LineReportType, form: TacForm): TacForm {
  if (form.tac.trim() === '') {
    const word = { start: 0, end: type.length, groupStart: 0, groupEnd: type.length };
    return {
      tac: `${type}=`,
      fields: [{ id: 'type', text: type, ...word }],
      other: [],
    };
  }
  return form;
}

/**
 * Write one field. An empty value takes the group out of the report.
 * @param type - Report type
 * @param form - Report as fields
 * @param id - Field
 * @param value - New value
 * @example
 * // replaceGroup('METAR', form, 'wind', '18015KT').tac;
 */
export function replaceGroup(
  type: LineReportType,
  form: TacForm,
  id: string,
  value: string,
): TacEdit {
  const field = fieldOf(form, id);
  if (value.trim() === '') {
    return field ? cut(form, field) : { tac: form.tac, start: 0, end: 0 };
  }
  if (!field) {
    return insert(framed(type, form), id, value);
  }
  return {
    tac: form.tac.slice(0, field.start) + value + form.tac.slice(field.end),
    start: field.start,
    end: field.start + value.length,
  };
}

/**
 * Take groups out of the report.
 * @example
 * // removeGroups(form, ['wx#0', 'cloud#0']);
 */
export function removeGroups(form: TacForm, ids: string[]): string {
  const wanted = form.fields.filter((field) => ids.includes(field.id));
  return wanted
    .sort((a, b) => b.groupStart - a.groupStart)
    .reduce((tac, field) => cut({ ...form, tac }, field).tac, form.tac);
}
