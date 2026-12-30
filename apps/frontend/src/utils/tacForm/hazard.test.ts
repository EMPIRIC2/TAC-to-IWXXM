/**
 * TC-UFB-050 / TC-UFB-051 — a SIGMET or AIRMET is read as fields with their
 * place in the text, one change touches one group, and another hazard takes
 * its own groups with it.
 * [Corpus: tests TC-UFB-050 TC-UFB-051] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { RECORDED_NAMES, recordedReport } from '@/test/breakdownSamples';
import { dropField, formOf, leaveField, startState, typeValue, undo } from './actions';
import { hazardChoices } from './hazard';
import { changeHazard } from './hazardActions';
import { hazardLines } from './layout';
import { parseTac } from './parse';
import type { FormReportType, HazardReportType } from './types';
import { fieldOf } from './types';

const SIGMET =
  'TTZP SIGMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR EMBD TS OBS AT 1150Z WI N1200 W06000 - N1400 W05800 - N1200 W05600 - N1200 W06000 TOP FL450 MOV W 10KT NC=';
const ASH =
  'TTZP SIGMET 6 VALID 241200/241600 TTPP- TTZP PIARCO FIR VA ERUPTION MT SOUFRIERE PSN N1320 W06111 VA CLD OBS AT 1150Z FL250/370 MOV E 15KT NC=';
const CYCLONE =
  'TTZP SIGMET 5 VALID 241200/241600 TTPP- TTZP PIARCO FIR TC GLORIA PSN N1200 W06000 CB OBS AT 1150Z WI 250NM OF TC CENTRE TOP ABV FL450 NC=';

const HAZARDS = RECORDED_NAMES.map((name) => recordedReport(name))
  .filter(({ product }) => ['SIGMET', 'AIRMET'].includes(product))
  .map(({ id, product, tac }) => ({ id, type: product as FormReportType, tac }));

/** Field texts by id. */
const texts = (type: FormReportType, tac: string) =>
  Object.fromEntries(parseTac(type, tac).fields.map((field) => [field.id, field.text]));
const others = (type: FormReportType, tac: string) =>
  parseTac(type, tac).other.map((field) => field.text);
const flat = (tac: string) => tac.replace(/\s+/g, ' ').trim();
const sigmet = (tac = SIGMET) => startState('SIGMET', tac);

describe('AC13 SIGMET and AIRMET to fields', () => {
  it('reads each group of a SIGMET', () => {
    expect(texts('SIGMET', SIGMET)).toEqual({
      unit: 'TTZP',
      type: 'SIGMET',
      seq: '2',
      sval: '241200/241600',
      mwo: 'TTPP',
      fir: 'TTZP PIARCO FIR',
      phen: 'EMBD TS',
      stat: 'OBS',
      at: '1150Z',
      area: 'N1200 W06000 - N1400 W05800 - N1200 W05600 - N1200 W06000',
      lev: 'TOP FL450',
      mov: 'W 10KT',
      chg: 'NC',
    });
    expect(others('SIGMET', SIGMET)).toEqual([]);
  });

  it('reads the volcano before the ash cloud', () => {
    expect(texts('SIGMET', ASH)).toMatchObject({
      volcano: 'MT SOUFRIERE',
      vpsn: 'N1320 W06111',
      phen: 'VA CLD',
    });
  });

  it('reads the name, centre and extent of a cyclone', () => {
    expect(texts('SIGMET', CYCLONE)).toMatchObject({
      phen: 'TC',
      cname: 'GLORIA',
      cpsn: 'N1200 W06000',
      extent: 'WI 250NM OF TC CENTRE',
      lev: 'TOP ABV FL450',
    });
    expect(others('SIGMET', CYCLONE)).toEqual([]);
  });

  it.each([
    ['airmet_wind', { phen: 'SFC WIND', hwind: '040/40KT' }],
    ['airmet_vis', { phen: 'SFC VIS', hvis: '1500M', cause: 'BR' }],
    ['airmet_cloud', { phen: 'BKN CLD', base: '400/3000FT', mov: 'STNR' }],
  ] as const)('reads the value of %s', (name, wanted) => {
    expect(texts('AIRMET', recordedReport(name).tac)).toMatchObject(wanted);
  });

  it.each([
    ['sigmet_fcst', 'OBS AND FCST', /^FCST AT 1600Z WI N1200/],
    ['sigmet_tc', 'OBS', /^FCST AT 1600Z TC CENTRE PSN/],
    ['sigmet_heading', 'FCST', /^N OF N2635$/],
  ] as const)('keeps the text of %s that has no field', (name, status, rest) => {
    const { tac } = recordedReport(name);
    const report = tac.replace(/^WSAZ31.*\n/, '');
    expect(texts('SIGMET', report).stat).toBe(status);
    expect(others('SIGMET', report)).toEqual([expect.stringMatching(rest)]);
  });

  it('keeps a cancelled SIGMET as typed', () => {
    const { tac } = recordedReport('sigmet_cnl');
    expect(others('SIGMET', tac)).toEqual(['CNL SIGMET 3 241200/241600']);
    expect(texts('SIGMET', tac)).not.toHaveProperty('phen');
  });

  it.each(['SIGMET', 'AIRMET'] as const)('reads each official %s hazard', (type) => {
    for (const { code } of hazardChoices(type)) {
      const tac = `TTZP ${type} 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR ${code} OBS NC=`;
      expect(texts(type, tac).phen).toBe(code);
      expect(others(type, tac)).toEqual([]);
    }
  });

  it('reads a hazard that no list has', () => {
    const tac = SIGMET.replace('EMBD TS', 'XXX TURB');
    expect(texts('SIGMET', tac).phen).toBe('XXX TURB');
    expect(others('SIGMET', tac)).toEqual([]);
  });

  it('gives an empty text and a text without a type no fields', () => {
    expect(parseTac('SIGMET', '').fields).toEqual([]);
    expect(others('SIGMET', 'HELLO WORLD')).toEqual(['HELLO WORLD']);
  });

  it('keeps a held value without the words that close it', () => {
    const tac =
      'TTZP AIRMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR SFC VIS 1500M (B';
    const start = tac.length - 1;
    const form = parseTac('AIRMET', tac, [{ id: 'cause', start, end: tac.length }]);
    expect(fieldOf(form, 'cause')).toMatchObject({ text: 'B', groupStart: start - 1 });
  });

  it('knows a report that was only started', () => {
    expect(texts('AIRMET', 'TTZP AIRMET')).toEqual({ unit: 'TTZP', type: 'AIRMET' });
    expect(texts('AIRMET', 'TTZP AIRMET 1 VALID')).toMatchObject({ seq: '1' });
    expect(texts('SIGMET', 'TTZP SIGMET 1 TTPP- SEV TURB')).toMatchObject({
      mwo: 'TTPP',
      phen: 'SEV TURB',
    });
  });
});

describe('AC13 one change touches one group', () => {
  it.each(HAZARDS)('writes each field of $id letter by letter', ({ type, tac }) => {
    const report = tac.replace(/^WSAZ31.*\n/, '');
    const fields = parseTac(type, report).fields.filter(
      ({ id }) => !['type', 'CB', 'phen'].includes(id),
    );
    for (const { id, text } of fields) {
      let state = typeValue(startState(type, report), id, '');
      expect(fieldOf(formOf(state), id)).toBeUndefined();
      const value = flat(text);
      for (let length = 1; length <= value.length; length += 1) {
        state = typeValue(state, id, value.slice(0, length));
        const now = fieldOf(formOf(state), id)?.text;
        expect(now?.trimEnd()).toBe(value.slice(0, length).trimEnd());
      }
      expect(flat(state.tac)).toBe(flat(report));
    }
  });

  it('writes a movement with and without its word', () => {
    const still = typeValue(sigmet(), 'mov', 'STNR');
    expect(still.tac).toBe(SIGMET.replace('MOV W 10KT', 'STNR'));
    expect(typeValue(still, 'mov', 'E 5KT').tac).toBe(
      SIGMET.replace('MOV W 10KT', 'MOV E 5KT'),
    );
  });

  it.each([
    ['mwo', 'TTPP-', 'TTPP'],
    ['at', '11 50z', '1150Z'],
    ['fir', 'ttzp  piarco fir', 'TTZP PIARCO FIR'],
  ])('writes only what %s can hold', (id, typed, wanted) => {
    expect(texts('SIGMET', typeValue(sigmet(), id, typed).tac)[id]).toBe(wanted);
  });

  it('puts a new group next to its neighbours, also after a text without a field', () => {
    const metar = startState('METAR', 'METAR TTPP 241200Z ABC123 9999=');
    expect(typeValue(metar, 'wind', '10012KT').tac).toBe(
      'METAR TTPP 241200Z 10012KT ABC123 9999=',
    );
    const { tac } = recordedReport('sigmet_heading');
    const report = tac.replace(/^WSAZ31.*\n/, '').replace(' FL250/370', '');
    expect(typeValue(sigmet(report), 'lev', 'FL100').tac).toContain(
      'N OF N2635 FL100 STNR',
    );
  });

  it('completes the time with its Z', () => {
    const state = leaveField(typeValue(sigmet(), 'at', '1200'), 'at');
    expect(state.tac).toBe(SIGMET.replace('1150Z', '1200Z'));
  });

  it('builds a report from nothing', () => {
    const typed: [string, string][] = [
      ['unit', 'TTZP'],
      ['seq', '1'],
      ['sval', '241200/241600'],
      ['mwo', 'TTPP'],
      ['fir', 'TTZP PIARCO FIR'],
      ['phen', 'SFC VIS'],
      ['hvis', '1500M'],
      ['cause', 'BR'],
      ['stat', 'OBS'],
      ['chg', 'NC'],
    ];
    const state = typed.reduce(
      (now, [id, value]) => typeValue(now, id, value),
      startState('AIRMET', ''),
    );
    expect(state.tac).toBe(
      'TTZP AIRMET 1 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR SFC VIS 1500M (BR) OBS NC=',
    );
  });
});

describe('AC13 AC42 change of hazard', () => {
  it('writes only the hazard when no group belongs to it', () => {
    const state = changeHazard(sigmet(), 'SEV TURB');
    expect(state.tac).toBe(SIGMET.replace('EMBD TS', 'SEV TURB'));
    expect(state.undo).toBeNull();
  });

  it('takes the volcano with the ash cloud, and undo brings both back', () => {
    const state = changeHazard(sigmet(ASH), 'SEV TURB');
    expect(state.tac).toContain('PIARCO FIR SEV TURB OBS AT 1150Z');
    expect(state.undo).toMatchObject({ label: 'Hazard details removed' });
    expect(undo(state).tac).toBe(ASH);
  });

  it('writes the cloud word of a cyclone, and takes it out again', () => {
    const cyclone = changeHazard(sigmet(), 'TC');
    expect(cyclone.tac).toContain('PIARCO FIR TC CB OBS AT 1150Z');
    expect(typeValue(cyclone, 'cname', 'GLORIA').tac).toContain('TC GLORIA CB OBS');
    const back = changeHazard(cyclone, 'EMBD TS');
    expect(back).toMatchObject({ tac: SIGMET, undo: null });
    expect(changeHazard(sigmet(CYCLONE), 'TC').tac).toBe(CYCLONE);
  });

  it('keeps a hazard that is not listed in its field', () => {
    const state = changeHazard(sigmet(), 'XXX TURB');
    expect(state.tac).toBe(SIGMET.replace('EMBD TS', 'XXX TURB'));
    expect(fieldOf(formOf(state), 'phen')?.text).toBe('XXX TURB');
  });
});

describe('AC13 lines of the form', () => {
  const lines = (type: HazardReportType, tac: string) =>
    hazardLines(parseTac(type, tac), { open: [], hidden: [] }).lines[1];

  it('shows the fields of the hazard next to it', () => {
    expect(lines('SIGMET', SIGMET)).toEqual(['fir', 'phen', 'stat', 'at']);
    expect(lines('SIGMET', ASH)?.slice(1, 4)).toEqual(['phen', 'volcano', 'vpsn']);
    const wind = recordedReport('airmet_wind').tac;
    expect(lines('AIRMET', wind)?.slice(1, 3)).toEqual(['phen', 'hwind']);
    expect(lines('AIRMET', '')).toEqual(['fir', 'phen', 'stat', 'at']);
  });

  it('takes the time out and offers it again', () => {
    const state = dropField(sigmet(), 'at');
    expect(state.tac).toBe(SIGMET.replace(' AT 1150Z', ''));
    expect(hazardLines(formOf(state), state).adds).toEqual(['at']);
    expect(dropField(state, 'unit')).toBe(state);
  });
});
