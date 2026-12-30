/**
 * TC-UFB-085 — the form hides no text and changes only what is typed: text
 * after the equals sign, small letters, and a field that is only visited.
 * [Corpus: tests TC-UFB-085] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { TTPP } from '@/test/batchApiFake';
import { CONVERT_EXAMPLES } from '../convertExamples';
import { formOf, leaveField, startState, typeValue } from './actions';
import { parseTac } from './parse';
import { fieldOf, type FormReportType } from './types';

const SIGMET = CONVERT_EXAMPLES.SIGMET as string;
const VAA = `${(CONVERT_EXAMPLES.VAA as string).replace(/=\s*$/, '')}=`;
const TCA = CONVERT_EXAMPLES.TCA as string;

describe('AC12 text after the equals sign', () => {
  it.each([
    ['SIGMET', SIGMET],
    ['VAA', VAA],
  ] as [FormReportType, string][])('names it for %s', (type, tac) => {
    const form = parseTac(type, `${tac}\n${TTPP}\n`);
    expect(form.other.at(-1)).toMatchObject({ id: '', text: TTPP });
    expect(form.tac.slice(form.other.at(-1)?.start, form.other.at(-1)?.end)).toBe(TTPP);
    expect(parseTac(type, `${tac}\n`).other).toEqual(parseTac(type, tac).other);
  });
});

describe('AC13 a report in small letters', () => {
  it.each([
    ['METAR', TTPP, 'wind', '18015KT'],
    ['SIGMET', SIGMET, 'chg', 'WKN'],
    ['VAA', VAA, 'ADVISORY NR', '2026/99'],
    ['TCA', TCA, 'MAX WIND', '99KT'],
  ] as [FormReportType, string, string, string][])(
    '%s has the same fields, and only the typed one changes',
    (type, tac, id, value) => {
      const small = tac.toLowerCase();
      const texts = (text: string) =>
        parseTac(type, text).fields.map((field) => `${field.id} ${field.text}`);
      expect(texts(small)).toEqual(texts(tac));
      const field = fieldOf(parseTac(type, small), id);
      const next = typeValue(startState(type, small), id, value).tac;
      expect(next).toBe(small.slice(0, field?.start) + value + small.slice(field?.end));
    },
  );
});

describe('AC11 a field that is only visited', () => {
  it('stays as it is, and is completed after a change', () => {
    const state = startState('METAR', TTPP.replace('241200Z', '241200'));
    expect(leaveField(state, 'time')).toBe(state);
    const typed = leaveField(typeValue(state, 'time', '241300'), 'time');
    expect(fieldOf(formOf(typed), 'time')?.text).toBe('241300Z');
  });
});
