/**
 * Read and write a report with one label for each line.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { LABEL_TITLES, labelsOf } from './labels';
import type {
  LabelReportType,
  ReportGrammar,
  TacField,
  TacForm,
  TacPin,
} from './types';

const LINE = /^([ \t]*)([A-Z][A-Z\d+ ]*?)[ \t]*:[ \t]*/;

/** Field name of a label; earlier templates have other words for some. */
function nameOf(label: string): string {
  return label
    .replace(/[ \t]+/g, ' ')
    .replace(/^EST VA /, 'OBS VA ')
    .replace(/^SUMMIT ELEV$/, 'SOURCE ELEV')
    .replace(/(\+\d+) ?HR$/, '$1 HR');
}

/** One label with its value, or a line without a label. */
interface Entry {
  name: string;
  hasLabel: boolean;
  groupStart: number;
  start: number;
  end: number;
}

/** One line of the report. */
function entryOf(text: string, at: number): Entry {
  const label = LINE.exec(text);
  const groupStart = at + text.length - text.trimStart().length;
  const start = label ? at + label[0].length : groupStart;
  return {
    name: label ? nameOf(label[2] as string) : '',
    hasLabel: label !== null,
    groupStart,
    start,
    end: Math.max(start, at + text.trimEnd().length),
  };
}

/** Labels of the first report. A line without a label goes on with its value. */
function entriesOf(tac: string): Entry[] {
  const close = tac.indexOf('=');
  const report = close < 0 ? tac : tac.slice(0, close);
  const entries: Entry[] = [];
  let at = 0;
  for (const text of report.split('\n')) {
    const entry = entryOf(text, at);
    const last = entries.at(-1);
    at += text.length + 1;
    if (text.trim() !== '') {
      if (last?.hasLabel && !entry.hasLabel) {
        last.end = entry.end;
      } else {
        entries.push(entry);
      }
    }
  }
  return entries;
}

/** Whether the first line is the title of a report. */
function isTitle(entry: Entry, index: number, tac: string): boolean {
  const text = tac.slice(entry.start, entry.end);
  return index === 0 && !entry.hasLabel && /(?:ADVISORY|VONA)$/i.test(text);
}

/**
 * Read a report with labels.
 * @param type - Report type
 * @param tac - Report text
 * @param pins - Places that stay in their field, with the space at their end
 * @example
 * // readLabels('VAA', 'VA ADVISORY\nDTG: 20240923/0130Z=', []).fields.length; // 2
 */
export function readLabels(
  type: LabelReportType,
  tac: string,
  pins: TacPin[],
): TacForm {
  const fields: TacField[] = [];
  const other: TacField[] = [];
  entriesOf(tac).forEach((entry, index) => {
    const isKnown =
      labelsOf(type).includes(entry.name) &&
      !fields.some((field) => field.id === entry.name);
    const id = isTitle(entry, index, tac) ? 'type' : isKnown ? entry.name : '';
    // A space that the operator just typed still belongs to the value.
    const pin = pins.find((one) => one.id === id && one.start === entry.start);
    const end = Math.max(entry.end, pin?.end ?? 0);
    const { start } = id === '' ? { start: entry.groupStart } : entry;
    (id === '' ? other : fields).push({
      id,
      start,
      end,
      groupStart: entry.groupStart,
      groupEnd: end,
      text: tac.slice(start, end),
    });
  });
  return { tac, fields, other };
}

/**
 * Grammar of a report with labels.
 * @param type - Report type
 * @example
 * // labelGrammar('TCA').title; // 'TC ADVISORY'
 */
export function labelGrammar(type: LabelReportType): ReportGrammar {
  return {
    title: LABEL_TITLES[type],
    read: (tac, pins) => readLabels(type, tac, pins),
    rank: (id) => labelsOf(type).indexOf(id),
    around: (_form, id) => [`\n${id}: `, ''],
    clean: (_id, value) =>
      value
        .toUpperCase()
        .replace(/[\s=]+/g, ' ')
        .trimStart(),
  };
}
