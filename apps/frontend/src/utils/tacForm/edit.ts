/**
 * Change one field of a report and leave every other character as it is.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { grammarOf } from './parse';
import type { FormReportType, ReportGrammar, TacField, TacForm } from './types';
import { fieldOf, otherInReport, pathOf } from './types';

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

/**
 * Text that a field can hold: capital letters, and no space that ends it.
 * @param id - Field
 * @param value - Typed text
 * @param type - Report type
 * @example
 * // cleanValue('station', 'tt pp'); // 'TTPP'
 */
export function cleanValue(
  id: string,
  value: string,
  type: FormReportType = 'METAR',
): string {
  return grammarOf(type).clean(id, value);
}

/** Put a group where a report of this type has it. */
function insert(
  grammar: ReportGrammar,
  form: TacForm,
  id: string,
  value: string,
): TacEdit {
  const rank = grammar.rank(id);
  const before = [
    ...form.fields.filter((field) => grammar.rank(field.id) < rank),
    ...otherInReport(form).filter(
      (group) => (grammar.otherRank?.(group.text) ?? Infinity) < rank,
    ),
  ]
    .sort((a, b) => a.start - b.start)
    .at(-1);
  const at = before?.groupEnd ?? 0;
  const [words, close] = grammar.around(form, id, value);
  const lead = before ? words : words.trimStart();
  const tail = before || form.tac === '' ? close : `${close} `;
  const start = at + lead.length;
  return {
    tac: form.tac.slice(0, at) + lead + value + tail + form.tac.slice(at),
    start,
    end: start + value.length,
  };
}

/** Write a group again with its words: `MOV W 10KT` in place of `STNR`. */
function rewrite(
  grammar: ReportGrammar,
  form: TacForm,
  field: TacField,
  value: string,
): TacEdit {
  const [words, close] = grammar.around(form, field.id, value);
  const lead = words.trimStart();
  const start = field.groupStart + lead.length;
  const head = form.tac.slice(0, field.groupStart);
  return {
    tac: head + lead + value + close + form.tac.slice(field.groupEnd),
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

/** A report always starts with its title and ends with an equals sign. */
function framed(grammar: ReportGrammar, form: TacForm): TacForm {
  return form.tac.trim() === '' ? grammar.read(`${grammar.title}=`, []) : form;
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
  type: FormReportType,
  form: TacForm,
  id: string,
  value: string,
): TacEdit {
  const grammar = grammarOf(type);
  const field = fieldOf(form, id);
  if (value.trim() === '') {
    return field ? cut(form, field) : { tac: form.tac, start: 0, end: 0 };
  }
  if (!field) {
    return insert(grammar, framed(grammar, form), id, value);
  }
  // An empty line and a movement have other words than the new value.
  if (field.text === '' || pathOf(id).name === 'mov') {
    return rewrite(grammar, form, field, value);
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
