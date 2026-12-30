/**
 * TC-UFB-044 — words and marks come from the answers of the service, and stay
 * only on text that has not changed.
 * [Corpus: tests TC-UFB-044] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { movedTo, statusOf, type TacChecks } from './status';

const TAC = 'METAR TTPP 241200Z 1012KT 9999=';
const issue = (
  severity: 'error' | 'warning' | 'info',
  message: string,
  start: number | null,
  end: number | null,
) => ({ code: 'X', severity, message, hint: null, step: 'lint' as const, start, end });
const word = (code: string, explanation: string) => ({
  code,
  explanation,
  start: TAC.indexOf(code),
  end: TAC.indexOf(code) + code.length,
});
const CHECKS: TacChecks = {
  tac: TAC,
  issues: [
    issue('error', 'whole report', 0, TAC.length),
    issue('error', 'no place', null, null),
    issue('warning', 'left out', 19, 25),
    issue('error', 'invalid wind', 19, 25),
    issue('warning', 'unknown station', 6, 10),
    issue('info', 'for information', 26, 30),
  ],
  segments: [word('241200Z', 'Day 24 at 12:00'), word('9999', '10 km')],
};
const at = (text: string) => ({
  start: TAC.indexOf(text),
  end: TAC.indexOf(text) + text.length,
});

describe('AC14 mark of a field', () => {
  it.each([
    ['1012KT', { level: 'error', text: 'invalid wind' }],
    ['TTPP', { level: 'warning', text: 'unknown station' }],
    ['9999', { level: 'ok', text: '10 km' }],
    ['241200Z', { level: 'ok', text: 'Day 24 at 12:00' }],
    ['METAR', null],
  ])('of %s', (text, expected) => {
    expect(statusOf(CHECKS, at(text))).toEqual(expected);
  });

  it('joins the words of a longer group', () => {
    const { start } = at('241200Z');
    expect(statusOf({ ...CHECKS, issues: [] }, { start, end: 30 })?.text).toBe(
      'Day 24 at 12:00; 10 km',
    );
  });
});

describe('AC14 an answer for an older text', () => {
  it('is used as it is for the same text', () => {
    expect(movedTo(CHECKS, TAC)).toBe(CHECKS);
  });

  it('gives no mark on the changed group and keeps the others', () => {
    const next = TAC.replace('1012KT', '10012KT');
    const moved = movedTo(CHECKS, next);
    expect(moved.issues.map((one) => one.message)).toEqual([
      'unknown station',
      'for information',
    ]);
    expect(moved.segments.map((one) => next.slice(one.start, one.end))).toEqual([
      '241200Z',
      '9999',
    ]);
  });

  it('keeps the marks next to a new group', () => {
    const next = TAC.replace('1012KT', '1012KT CAVOK');
    const moved = movedTo(CHECKS, next);
    expect(moved.issues.map((one) => one.message)).toContain('invalid wind');
    expect(moved.segments).toHaveLength(2);
  });

  it('drops the mark of a group that got one more character', () => {
    const moved = movedTo(CHECKS, TAC.replace('9999', '99990'));
    expect(moved.segments).toHaveLength(1);
  });
});
