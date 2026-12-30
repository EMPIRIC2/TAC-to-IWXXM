/**
 * TC-UFB-042 / TC-UFB-043 — what each control of the form does to the text.
 * [Corpus: tests TC-UFB-042 TC-UFB-043] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import {
  addGroup,
  changeKind,
  dropField,
  dropGroup,
  formOf,
  leaveField,
  openField,
  setUnit,
  startState,
  toggleMark,
  typeValue,
  undo,
  UNDO_TARGET,
  unitsOf,
} from './actions';
import { fieldOf } from './types';

const METAR = 'METAR TTPP 241200Z 10012KT 9999 -SHRA FEW018 SCT030 29/24 Q1013=';
const TAF = 'TAF TTPP 241130Z 2412/2512 09012KT 9999 TEMPO 2414/2418 4000 SHRA=';
const metar = (tac = METAR) => startState('METAR', tac);
const taf = (tac = TAF) => startState('TAF', tac);

describe('AC13 typing', () => {
  it('keeps a value in its field letter by letter', () => {
    let state = metar();
    for (const typed of ['', '1', '18', '18015', '18015KT']) {
      state = typeValue(state, 'wind', typed);
      expect(fieldOf(formOf(state), 'wind')?.text ?? '').toBe(typed);
    }
    expect(state.tac).toBe(METAR.replace('10012KT', '18015KT'));
  });

  it('completes the value when the operator leaves the field', () => {
    const state = leaveField(typeValue(metar(), 'wind', '18015'), 'wind');
    expect(state.tac).toBe(METAR.replace('10012KT', '18015KT'));
    expect(leaveField(state, 'wind')).toBe(state);
  });

  it('closes an empty extra box and keeps the first one', () => {
    const opened = openField(metar(), 'cloud#2');
    expect(leaveField(opened, 'cloud#2').open).toEqual([]);
    const first = openField(metar(), 'rvr#0');
    expect(leaveField(first, 'rvr#0').open).toEqual(['rvr#0']);
  });

  it('forgets the place of a field that was cleared', () => {
    const state = leaveField(typeValue(metar(), 'wind', ''), 'wind');
    expect(state).toMatchObject({ tac: METAR.replace(' 10012KT', ''), pins: [] });
  });

  it('puts several typed groups in the next boxes', () => {
    const state = typeValue(metar(), 'wx#0', '-SHRA BR');
    expect(state.tac).toBe(METAR.replace('-SHRA', '-SHRA BR'));
    expect(state.target).toBe('wx#1');
  });

  it('opens the next box after a space', () => {
    const state = typeValue(metar(), 'wx#0', '-SHRA ');
    expect(state).toMatchObject({ tac: METAR, open: ['wx#1'], target: 'wx#1' });
  });

  it('opens no box after the last one', () => {
    const full = METAR.replace('-SHRA', '-SHRA BR FG');
    const state = typeValue(metar(full), 'wx#2', 'FG ');
    expect(state).toMatchObject({ tac: full, open: [], target: 'wx#2' });
  });

  it('starts a report', () => {
    expect(typeValue(metar(''), 'station', 'ttpp').tac).toBe('METAR TTPP=');
  });
});

describe('AC16 CAVOK', () => {
  it('takes weather and cloud out, and Undo brings them back', () => {
    const before = typeValue(metar(), 'vis', 'CAVO');
    const state = typeValue(before, 'vis', 'CAVOK');
    expect(state.tac).toBe('METAR TTPP 241200Z 10012KT CAVOK 29/24 Q1013=');
    expect(state.undo?.label).toBe('Weather and cloud removed');
    expect(undo(state).tac).toBe(METAR.replace('9999', 'CAVOK'));
  });

  it('touches only its own part of a TAF', () => {
    const state = typeValue(taf(TAF.replace('9999', '9999 BR')), '0.vis', 'CAVOK');
    expect(state.tac).toBe(
      TAF.replace('9999', '9999 BR').replace('4000 SHRA', 'CAVOK'),
    );
    expect(typeValue(state, '0.vis', 'CAVOK').undo).toBeNull();
  });
});

describe('AC16 not available, add and remove', () => {
  it.each([
    ['wind', '10012KT', '/////KT'],
    ['temp', '29/24', '/////'],
    ['qnh', 'Q1013', 'Q////'],
  ])('writes %s as missing and back', (id, old, missing) => {
    const state = dropField(metar(), id);
    expect(state.tac).toBe(METAR.replace(old, missing));
    expect(state.undo?.label).toBe('');
    expect(undo(state)).toMatchObject({ tac: METAR, target: id });
    expect(dropField(state, id).tac).toBe(METAR);
  });

  it('writes an empty field as missing', () => {
    expect(dropField(metar('METAR TTPP='), 'qnh').tac).toBe('METAR TTPP Q////=');
  });

  it('closes the boxes of a field that was removed', () => {
    const state = dropField(openField(metar(), 'wx#1'), 'wx#0');
    expect(state.open).toEqual([]);
  });

  it('clears a group that was missing from the start', () => {
    const state = dropField(metar(METAR.replace('10012KT', '/////KT')), 'wind');
    expect(state.tac).toBe(METAR.replace(' 10012KT', ''));
    expect(state.target).toBe('wind');
  });

  it('removes a field, says so, and brings it back', () => {
    const state = dropField(metar(), 'wx#0');
    expect(state).toMatchObject({
      tac: METAR.replace(' -SHRA', ''),
      hidden: ['wx'],
      target: UNDO_TARGET,
    });
    expect(state.undo?.label).toBe('Weather removed');
    expect(undo(state)).toMatchObject({ tac: METAR, hidden: [], target: 'wx#0' });
    expect(openField(state, 'wx#0')).toMatchObject({ hidden: [], target: 'wx#0' });
  });

  it('numbers one of several groups', () => {
    const state = dropField(metar(), 'cloud#1');
    expect(state.undo?.label).toBe('Cloud 2 removed');
    expect(state.hidden).toEqual([]);
  });

  it('removes a field that comes once', () => {
    const state = dropField(metar(METAR.replace('=', ' NOSIG=')), 'trend');
    expect(state.undo?.label).toBe('Trend removed');
  });

  it('changes nothing on a field that must stay', () => {
    const state = metar();
    expect(dropField(state, 'station')).toBe(state);
    expect(undo(state)).toBe(state);
  });
});

describe('AC16 units', () => {
  it('writes the other unit and goes back to the same text', () => {
    const state = setUnit(metar(), 'wind', 'MPS');
    expect(state.tac).toBe(METAR.replace('10012KT', '10006MPS'));
    expect(unitsOf(state).wind).toBe('MPS');
    expect(setUnit(state, 'wind', 'KT').tac).toBe(METAR);
  });

  it('changes every wind of a TAF', () => {
    const state = setUnit(taf(TAF.replace('4000', '18020KT 4000')), 'wind', 'MPS');
    expect(state.tac).toContain('09006MPS');
    expect(state.tac).toContain('18010MPS');
  });

  it('empties a value with no exact code in the other unit', () => {
    const state = setUnit(metar(), 'vis', 'SM');
    expect(state.tac).toBe(METAR.replace(' 9999', ''));
    expect(unitsOf(state).vis).toBe('SM');
    expect(leaveField(typeValue(state, 'vis', '3'), 'vis').tac).toContain(' 3SM ');
  });

  it('keeps the chosen unit of an empty report', () => {
    expect(unitsOf(setUnit(metar(''), 'qnh', 'A')).qnh).toBe('A');
  });
});

describe('AC16 report marks', () => {
  it.each([
    ['COR', 'METAR', 'METAR COR'],
    ['AUTO', '241200Z', '241200Z AUTO'],
  ] as const)('puts %s in and takes it out', (word, old, expected) => {
    const state = toggleMark(metar(), word);
    expect(state.tac).toBe(METAR.replace(old, expected));
    expect(toggleMark(state, word).tac).toBe(METAR);
  });

  it('keeps only the heading of a missing report', () => {
    const state = toggleMark(metar(), 'NIL');
    expect(state.tac).toBe('METAR TTPP 241200Z NIL=');
    expect(state.undo?.label).toBe('Groups removed');
    expect(toggleMark(state, 'NIL').tac).toBe(METAR);
  });

  it('has no removal to name when only the heading was there', () => {
    expect(toggleMark(metar('METAR TTPP'), 'NIL')).toMatchObject({
      tac: 'METAR TTPP NIL=',
      undo: { label: '' },
    });
    expect(toggleMark(metar(''), 'NIL').tac).toBe('METAR NIL=');
  });

  it('takes NIL out of a report that came with it', () => {
    expect(toggleMark(metar('METAR TTPP 241200Z NIL='), 'NIL').tac).toBe(
      'METAR TTPP 241200Z=',
    );
  });
});

describe('AC17 change groups', () => {
  it('adds one and goes to its period', () => {
    const state = addGroup(taf(), 'BECMG');
    expect(state).toMatchObject({
      tac: TAF.replace('=', ' BECMG='),
      target: '1.period',
    });
  });

  it('removes one and brings it back', () => {
    const state = dropGroup(taf(), 0);
    expect(state.tac).toBe(TAF.replace(' TEMPO 2414/2418 4000 SHRA', ''));
    expect(state).toMatchObject({
      target: UNDO_TARGET,
      undo: { label: 'TEMPO removed' },
    });
    expect(undo(state)).toMatchObject({ tac: TAF, target: '0.period' });
    expect(dropGroup(taf(), 4).tac).toBe(TAF);
  });

  it('writes a listed kind, and keeps a typed one in its field', () => {
    expect(changeKind(taf(), 0, 'PROB40 TEMPO').tac).toContain(
      'PROB40 TEMPO 2414/2418',
    );
    const typed = changeKind(taf(), 0, 'XXXX');
    expect(typed.tac).toBe(TAF.replace('TEMPO', 'XXXX'));
    expect(fieldOf(formOf(typed), '0.kind')?.text).toBe('XXXX');
    expect(fieldOf(formOf(typed), '0.vis')?.text).toBe('4000');
    expect(changeKind(taf(), 4, 'XXXX').tac).toBe(TAF);
  });
});
