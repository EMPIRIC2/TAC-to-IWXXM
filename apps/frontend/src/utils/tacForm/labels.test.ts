/**
 * TC-UFB-052 / TC-UFB-053 — the advisories and the volcano notice are read by
 * their labels, and one change touches one line.
 * [Corpus: tests TC-UFB-052 TC-UFB-053] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { RECORDED_NAMES, recordedReport } from '@/test/breakdownSamples';
import { dropField, formOf, startState, typeValue, undo } from './actions';
import { dropStep, openStep } from './hazardActions';
import { hoursOf, LABEL_SECTIONS, labelsOf } from './labels';
import { parseTac } from './parse';
import { readObserved, writeObserved } from './spaceWeather';
import type { FormReportType, LabelReportType } from './types';
import { fieldOf } from './types';

const TYPES = ['VAA', 'TCA', 'SWXA', 'VONA'] as const;
const LABELLED = RECORDED_NAMES.map((name) => recordedReport(name))
  .filter(({ product }) => (TYPES as readonly string[]).includes(product))
  .map(({ id, product, tac }) => ({ id, type: product as FormReportType, tac }));
const VAA = recordedReport('vaa').tac;
const VONA = recordedReport('vona').tac;
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

describe('AC13 labels to fields', () => {
  it.each(LABELLED)('gives every line of $id a field', ({ type, tac }) => {
    const form = parseTac(type, tac);
    expect(form.other).toEqual([]);
    const labels = tac.match(/^[A-Z][A-Z\d+ ]*(?=:)/gm) as string[];
    expect(form.fields.map((field) => field.id)).toEqual(['type', ...labels]);
  });

  it('reads a value on more than one line', () => {
    const contact = fieldOf(parseTac('VONA', VONA), 'CTC')?.text ?? '';
    expect(contact).toMatch(/^DUTY VOLCANOLOGIEST[^]*WWW\.VOLCANO\.COM$/);
  });

  it('knows the labels of earlier templates', () => {
    const tac =
      'VA ADVISORY\nSUMMIT ELEV: 1536M\nEST VA DTG: 23/0100Z\nFCST VA CLD +6HR: X';
    expect(parseTac('VAA', tac).fields.map((field) => field.id)).toEqual([
      'type',
      'SOURCE ELEV',
      'OBS VA DTG',
      'FCST VA CLD +6 HR',
    ]);
  });

  it('keeps a line without a known label as typed', () => {
    const tac = 'VA ADVISORY\nHELLO\n\nXYZ: 1\nMORE\nDTG: 20240923/0130Z\nDTG: 2=';
    expect(parseTac('VAA', tac).other.map((field) => field.text)).toEqual([
      'HELLO',
      'XYZ: 1\nMORE',
      'DTG: 2',
    ]);
    expect(parseTac('TCA', 'HELLO').other).toHaveLength(1);
  });

  it('shows each label of a type once', () => {
    for (const type of TYPES) {
      const shown = LABEL_SECTIONS[type].flatMap((one) => [
        ...one.labels,
        ...one.optional,
      ]);
      expect([...shown].sort()).toEqual([...labelsOf(type)].sort());
    }
    expect(hoursOf('RMK')).toBeNull();
  });
});

describe('AC13 one change touches one line', () => {
  it.each(LABELLED)('writes each line of $id letter by letter', ({ type, tac }) => {
    const fields = parseTac(type, tac).fields.filter(({ id }) => id !== 'type');
    for (const { id, text } of fields) {
      let state = typeValue(startState(type, tac), id, '');
      const value = flat(text);
      for (let length = 1; length <= value.length; length += 1) {
        state = typeValue(state, id, value.slice(0, length));
        expect(fieldOf(formOf(state), id)?.text).toBe(value.slice(0, length));
      }
      expect(flat(state.tac)).toBe(flat(tac));
      expect(
        state.tac.split('\n').filter((line) => line.startsWith(`${id}:`)),
      ).toHaveLength(1);
    }
  });

  it('builds an advisory from nothing', () => {
    let state = typeValue(startState('TCA', ''), 'TC', 'GLORIA');
    state = typeValue(state, 'DTG', '20040925/1900Z');
    expect(state.tac).toBe('TC ADVISORY\nDTG: 20040925/1900Z\nTC: GLORIA=');
  });

  it('writes the value of an empty line', () => {
    const state = startState('VONA', 'VONA\nONSET:\nDUR: NIL=');
    expect(typeValue(state, 'ONSET', 'NIL').tac).toBe('VONA\nONSET: NIL\nDUR: NIL=');
  });

  it('offers no way to remove a line', () => {
    const state = startState('VAA', VAA);
    expect(dropField(state, 'RMK')).toBe(state);
  });
});

describe('AC13 forecast steps', () => {
  const step = 'FCST VA CLD +18 HR';

  it('takes a step out, and undo brings it back', () => {
    const state = dropStep(startState('VAA', VAA), [step]);
    expect(state.tac).not.toContain(step);
    expect(state.undo).toMatchObject({ label: 'Forecast +18 HR removed' });
    expect(undo(state).tac).toBe(VAA);
  });

  it('opens and closes an empty step without a change of the text', () => {
    const open = openStep(startState('VAA', 'VA ADVISORY='), step);
    expect(open).toMatchObject({ tac: 'VA ADVISORY=', open: [step], target: step });
    expect(dropStep(open, [step])).toMatchObject({ tac: 'VA ADVISORY=', open: [] });
  });
});

describe('AC13 observed space weather', () => {
  it.each([
    [
      '08/0100Z SEV MNH MSH W18000 - E18000 DAYSIDE',
      ['MNH', 'MSH', 'DAYSIDE'],
      'W18000 - E18000',
    ],
    ['08/0100Z MOD HNH HSH ABV FL340', ['HNH', 'HSH'], 'ABV FL340'],
    ['08/0100Z XXX DAYLIGHT SIDE', ['DAYLIGHT SIDE'], ''],
    ['', [], ''],
  ])('splits %s and writes the same text', (value, areas, more) => {
    const parts = readObserved(value);
    expect(parts).toMatchObject({ areas, more });
    expect(writeObserved(parts)).toBe(value);
  });

  it('does not write a line with two strengths as one', () => {
    const value = '08/0100Z SEV MNH DAYSIDE MOD HNH';
    expect(writeObserved(readObserved(value))).not.toBe(value);
  });

  it('has the official areas', async () => {
    const { default: choices } = await import('@/data/fieldChoices.json');
    const { AREA_BANDS, AREA_SIDES } = await import('./spaceWeather');
    expect([...AREA_BANDS, ...AREA_SIDES].sort()).toEqual(
      choices.spaceWeatherArea.map(({ code }) => code).sort(),
    );
  });
});

/** Types with labels, so a new one is not forgotten here. */
const ALL: Record<LabelReportType, true> = {
  VAA: true,
  TCA: true,
  SWXA: true,
  VONA: true,
};
it('covers every type with labels', () => {
  expect(Object.keys(ALL).sort()).toEqual([...TYPES].sort());
});
