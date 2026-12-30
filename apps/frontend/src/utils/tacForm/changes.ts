/**
 * Change groups of a TAF, and the bars of its timeline.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { TacField, TacForm } from './types';
import { fieldOf, pathOf } from './types';

/** Kinds of change that a TAF can have. */
export const CHANGE_KINDS = [
  'BECMG',
  'TEMPO',
  'FM',
  'PROB30',
  'PROB40',
  'PROB30 TEMPO',
  'PROB40 TEMPO',
] as const;

/**
 * One change group of a TAF.
 * @example
 * // { row: 0, kind: 'TEMPO', period: '2414/2418', fields: [] }
 */
export interface TafChange {
  row: number;
  kind: string;
  period: string;
  fields: TacField[];
}

/**
 * Change groups in report order.
 * @param form - TAF as fields
 * @example
 * // changesOf(form).map((change) => change.kind); // ['TEMPO', 'BECMG']
 */
export function changesOf(form: TacForm): TafChange[] {
  return form.fields
    .filter((field) => pathOf(field.id).name === 'kind')
    .map((kind, row) => ({
      row,
      kind: kind.text.replace(/\s+/g, ' '),
      period: fieldOf(form, `${row}.period`)?.text ?? '',
      fields: form.fields.filter((field) => pathOf(field.id).row === row),
    }));
}

/**
 * Add an empty change group at the end of the report.
 * @param form - TAF as fields
 * @param kind - Kind of change
 * @example
 * // addChange(form, 'TEMPO'); // 'TAF TTPP 2412/2512 TEMPO='
 */
export function addChange(form: TacForm, kind: string): string {
  const close = form.tac.indexOf('=');
  const end = close < 0 ? form.tac.length : close;
  const report = form.tac.slice(0, end).trimEnd() || 'TAF';
  return `${report} ${kind}${form.tac.slice(end) || '='}`;
}

/**
 * Take a change group out, with all its groups.
 * @param form - TAF as fields
 * @param row - Place of the change group
 * @example
 * // removeChange(form, 0);
 */
export function removeChange(form: TacForm, row: number): string {
  const first = fieldOf(form, `${row}.kind`);
  if (!first) {
    return form.tac;
  }
  const close = form.tac.indexOf('=');
  const next = fieldOf(form, `${row + 1}.kind`)?.start;
  const end = next ?? (close < 0 ? form.tac.length : close);
  const tail = form.tac.slice(end);
  const head = form.tac.slice(0, first.start).trimEnd();
  return head + (next === undefined ? '' : ' ') + tail;
}

/** Period of a change in the form that its new kind has. */
function periodFor(form: TacForm, row: number, kind: string): string {
  const period = fieldOf(form, `${row}.period`)?.text ?? '';
  const start = /^\d{4}/.exec(period)?.[0];
  if (!start || period.includes('/') !== (kind === 'FM')) {
    return period;
  }
  const end = fieldOf(form, 'valid')?.text.slice(5) || start;
  return kind === 'FM' ? `${start}00` : `${start}/${end}`;
}

/**
 * Write a change group as another kind. `FM` has a start only, so the period
 * is written again: another kind ends with the forecast.
 * @param form - TAF as fields
 * @param row - Place of the change group
 * @param kind - New kind
 * @example
 * // setKind(form, 0, 'BECMG');
 */
export function setKind(form: TacForm, row: number, kind: string): string {
  const word = fieldOf(form, `${row}.kind`);
  if (!word) {
    return form.tac;
  }
  const text = periodFor(form, row, kind);
  const space = kind !== 'FM' && text ? ' ' : '';
  const end = fieldOf(form, `${row}.period`)?.end ?? word.end;
  return form.tac.slice(0, word.start) + kind + space + text + form.tac.slice(end);
}

/**
 * One bar of the timeline, in percent of the forecast.
 * @example
 * // { kind: 'TEMPO', left: 8.3, width: 16.7, isTemporary: true }
 */
export interface TimelineBar {
  row: number;
  kind: string;
  left: number;
  width: number;
  isTemporary: boolean;
}

/**
 * Timeline of a forecast: five times and one bar for each change.
 * @example
 * // { ticks: ['12:00', '18:00', '00:00', '06:00', '12:00'], bars: [] }
 */
export interface Timeline {
  ticks: string[];
  bars: TimelineBar[];
}

/**
 * Timeline of a TAF, or null when it has no valid period.
 * @param form - TAF as fields
 * @example
 * // timelineOf(form)?.bars.length;
 */
export function timelineOf(form: TacForm): Timeline | null {
  const valid = /^(\d\d)(\d\d)\/(\d\d)(\d\d)$/.exec(fieldOf(form, 'valid')?.text ?? '');
  if (!valid) {
    return null;
  }
  // Hours from the first day; a smaller day number is in the next month.
  const hour = (day: string, time: string) =>
    ((Number(day) - Number(valid[1]) + 31) % 31) * 24 + Number(time);
  const start = Number(valid[2]);
  const length = hour(valid[3] as string, valid[4] as string) - start;
  if (length <= 0) {
    return null;
  }
  const ticks = [0, 1, 2, 3, 4].map((step) => {
    const time = Math.round(start + (length * step) / 4) % 24;
    return `${String(time).padStart(2, '0')}:00`;
  });
  const bars = changesOf(form).flatMap((change) => {
    const period = /^(\d\d)(\d\d)(?:\/(\d\d)(\d\d)|\d\d)$/.exec(change.period);
    if (!period) {
      return [];
    }
    const from = hour(period[1] as string, period[2] as string) - start;
    const to = period[3] ? hour(period[3], period[4] as string) - start : length;
    if (from < 0 || to > length || to <= from) {
      return [];
    }
    return [
      {
        row: change.row,
        kind: change.kind,
        left: (from / length) * 100,
        width: ((to - from) / length) * 100,
        isTemporary: /TEMPO|PROB/.test(change.kind),
      },
    ];
  });
  return { ticks, bars };
}
