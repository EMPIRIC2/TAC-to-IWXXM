/**
 * TC-UFB-040 / TC-UFB-041 — a METAR, SPECI or TAF is read as fields with their
 * place in the text, and one change touches one group.
 * [Corpus: tests TC-UFB-040 TC-UFB-041] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { RECORDED_NAMES, recordedReport } from '@/test/breakdownSamples';
import { cleanValue, removeGroups, replaceGroup } from './edit';
import { parseTac } from './parse';
import type { LineReportType } from './types';
import { fieldOf } from './types';

const METAR =
  'METAR COR TTPP 241200Z AUTO 10012KT 080V120 1 1/2SM 2000NE R10/1200 R28L/P2000 -SHRA BR FEW018 SCT040CB 29/24 Q1013 RERA RETS WS ALL RWY TEMPO 4000 SHRA RMK HZY T=1=';
const TAF =
  'TAF AMD TTPP 241130Z 2412/2512 09012KT 9999 FEW018 TEMPO 2414/2418 4000 SHRA BKN014 PROB30 TEMPO 2420/2422 TS FM250000 07006KT CAVOK=';

/** Recorded reports of the three types. */
const RECORDED = RECORDED_NAMES.map((name) => recordedReport(name))
  .filter(({ product }) => ['METAR', 'SPECI', 'TAF'].includes(product))
  .map(({ id, product, tac }) => ({ id, type: product as LineReportType, tac }));

/** Field texts by id. */
const texts = (type: LineReportType, tac: string) =>
  Object.fromEntries(parseTac(type, tac).fields.map((field) => [field.id, field.text]));
const others = (type: LineReportType, tac: string) =>
  parseTac(type, tac).other.map((field) => field.text);

describe('AC11 AC12 report to fields', () => {
  it('reads each group of a METAR', () => {
    expect(texts('METAR', METAR)).toEqual({
      type: 'METAR',
      COR: 'COR',
      station: 'TTPP',
      time: '241200Z',
      AUTO: 'AUTO',
      wind: '10012KT 080V120',
      vis: '1 1/2SM 2000NE',
      'rvr#0': 'R10/1200',
      'rvr#1': 'R28L/P2000',
      'wx#0': '-SHRA',
      'wx#1': 'BR',
      'cloud#0': 'FEW018',
      'cloud#1': 'SCT040CB',
      temp: '29/24',
      qnh: 'Q1013',
      recent: 'RERA RETS',
      shear: 'WS ALL RWY',
      trend: 'TEMPO 4000 SHRA',
      rmk: 'HZY T',
    });
  });

  it('reads the base and each change group of a TAF', () => {
    expect(texts('TAF', TAF)).toEqual({
      type: 'TAF',
      AMD: 'AMD',
      station: 'TTPP',
      time: '241130Z',
      valid: '2412/2512',
      wind: '09012KT',
      vis: '9999',
      'cloud#0': 'FEW018',
      '0.kind': 'TEMPO',
      '0.period': '2414/2418',
      '0.vis': '4000',
      '0.wx#0': 'SHRA',
      '0.cloud#0': 'BKN014',
      '1.kind': 'PROB30 TEMPO',
      '1.period': '2420/2422',
      '1.wx#0': 'TS',
      '2.kind': 'FM',
      '2.period': '250000',
      '2.wind': '07006KT',
      '2.vis': 'CAVOK',
    });
  });

  it.each([
    ['METAR', 'METAR TTPP 241200Z 10012KT 9999 ABC123 FEW018 29/24 Q1013=', ['ABC123']],
    ['METAR', 'METAR TTPP 241200Z 10012KT 9999 10014KT=', ['10014KT']],
    ['METAR', 'METAR TTPP 241200Z 10012KT 9999 FEW018 2000NE=', ['2000NE']],
    [
      'TAF',
      'TAF TTPP 241130Z 2412/2512 09012KT Q1013 TX30/2418Z=',
      ['Q1013', 'TX30/2418Z'],
    ],
  ] as const)('keeps a group that has no field: %s %s', (type, tac, expected) => {
    expect(others(type, tac)).toEqual(expected);
  });

  it.each([
    ['1012KT', 'wind'],
    ['FEW01', 'cloud#0'],
    ['Q101', 'qnh'],
    ['9/24', 'temp'],
    ['999', 'vis'],
    ['//', 'wx#0'],
    ['NIL', 'NIL'],
    ['WS R10', 'shear'],
    ['NOSIG', 'trend'],
    ['RMK', 'rmk'],
    ['28/24', 'temp'],
    ['21///', 'temp'],
    ['VV///', 'cloud#0'],
    ['VCTS', 'wx#0'],
  ])('puts %s in the field it was meant for: %s', (group, id) => {
    expect(texts('METAR', `METAR TTPP 241200Z ${group}`)).toHaveProperty([id]);
  });

  it('reads part of a mile with no whole mile before it', () => {
    expect(texts('METAR', '1/2SM')).toEqual({ vis: '1/2SM' });
  });

  it('reads no fields in an empty text', () => {
    expect(parseTac('METAR', '')).toEqual({ tac: '', fields: [], other: [] });
  });

  it('reads the remarks field without its first word', () => {
    const field = fieldOf(parseTac('METAR', 'METAR RMK HZY='), 'rmk');
    expect(field).toMatchObject({ start: 10, end: 13, groupStart: 6, groupEnd: 13 });
  });
});

describe('AC13 a held place stays in its field while it is typed', () => {
  const at = (tac: string, text: string, id: string) => ({
    id,
    start: tac.indexOf(text),
    end: tac.indexOf(text) + text.length,
  });

  it('keeps a wrong value in its field', () => {
    const tac = 'METAR TTPP 24 10012KT 9999 XX=';
    const pins = [at(tac, '24', 'time'), at(tac, 'XX', 'wx#0')];
    const form = parseTac('METAR', tac, pins);
    expect(fieldOf(form, 'time')?.text).toBe('24');
    expect(fieldOf(form, 'wx#0')?.text).toBe('XX');
    expect(form.other).toEqual([]);
  });

  it('keeps the words of one value together', () => {
    const tac = 'METAR TTPP 241200Z 10012KT 08 9999=';
    const form = parseTac('METAR', tac, [at(tac, '10012KT 08', 'wind')]);
    expect(fieldOf(form, 'wind')?.text).toBe('10012KT 08');
    expect(fieldOf(form, 'vis')?.text).toBe('9999');
  });

  it('keeps the number of an empty box free', () => {
    const tac = 'METAR TTPP 241200Z FEW018 BKN040=';
    const form = parseTac('METAR', tac, [{ id: 'cloud#1', start: 25, end: 25 }]);
    expect(form.fields.map((field) => field.id)).toEqual([
      'type',
      'station',
      'time',
      'cloud#0',
      'cloud#2',
    ]);
  });

  it('keeps a trend and a kind of change that are not known', () => {
    const metar = 'METAR TTPP 241200Z NOS RMK A=';
    expect(
      fieldOf(parseTac('METAR', metar, [at(metar, 'NOS', 'trend')]), 'trend')?.text,
    ).toBe('NOS');
    const taf = 'TAF TTPP 241130Z 2412/2512 XXXX 2414/2418 4000=';
    const form = parseTac('TAF', taf, [at(taf, 'XXXX', '0.kind')]);
    expect(fieldOf(form, '0.kind')?.text).toBe('XXXX');
    expect(fieldOf(form, '0.vis')?.text).toBe('4000');
  });
});

describe('AC13 one change touches one group', () => {
  it.each([
    ['wind', '18015KT', METAR.replace('10012KT 080V120', '18015KT')],
    ['cloud#1', 'BKN050', METAR.replace('SCT040CB', 'BKN050')],
    ['rmk', 'NONE', METAR.replace('HZY T', 'NONE')],
  ])('writes %s', (id, value, expected) => {
    expect(replaceGroup('METAR', parseTac('METAR', METAR), id, value).tac).toBe(
      expected,
    );
  });

  it.each(RECORDED)('loses no character of $id', ({ type, tac }) => {
    const form = parseTac(type, tac);
    for (const field of form.fields) {
      expect(replaceGroup(type, form, field.id, field.text).tac).toBe(tac);
    }
    const read = [...form.fields, ...form.other];
    const rest = read
      .sort((a, b) => b.groupStart - a.groupStart)
      .reduce(
        (text, field) => text.slice(0, field.groupStart) + text.slice(field.groupEnd),
        tac.includes('=') ? tac.slice(0, tac.indexOf('=')) : tac,
      );
    expect(rest.trim()).toBe('');
  });
});

describe('AC16 add and remove a group', () => {
  const short = 'METAR TTPP 241200Z 10012KT 9999 FEW018 29/24 Q1013=';
  it.each([
    ['wx#0', '-SHRA', short.replace(' FEW018', ' -SHRA FEW018')],
    ['cloud#1', 'BKN030', short.replace(' 29/24', ' BKN030 29/24')],
    ['rmk', 'HZY', short.replace('=', ' RMK HZY=')],
    ['trend', 'NOSIG', short.replace('=', ' NOSIG=')],
    ['COR', 'COR', short.replace('METAR', 'METAR COR')],
    ['AUTO', 'AUTO', short.replace('241200Z', '241200Z AUTO')],
  ])('puts %s where a report has it', (id, value, expected) => {
    expect(replaceGroup('METAR', parseTac('METAR', short), id, value).tac).toBe(
      expected,
    );
  });

  it('starts an empty report with its type and an equals sign', () => {
    const edit = replaceGroup('SPECI', parseTac('SPECI', ''), 'station', 'TTPP');
    expect(edit).toEqual({ tac: 'SPECI TTPP=', start: 6, end: 10 });
  });

  it('puts the first group of a text that has no type at the start', () => {
    const form = parseTac('METAR', '241200Z 10012KT');
    expect(replaceGroup('METAR', form, 'station', 'TTPP').tac).toBe(
      'TTPP 241200Z 10012KT',
    );
  });

  it('writes the time of an FM group without a space', () => {
    const form = parseTac('TAF', 'TAF TTPP FM 07006KT=');
    expect(replaceGroup('TAF', form, '0.period', '250000').tac).toBe(
      'TAF TTPP FM250000 07006KT=',
    );
  });

  it('takes a group and its first word out', () => {
    const form = parseTac('METAR', METAR);
    expect(removeGroups(form, ['rmk', 'wx#0', 'wx#1'])).toBe(
      METAR.replace(' -SHRA BR', '').replace(' RMK HZY T', ''),
    );
    expect(replaceGroup('METAR', form, 'type', '').tac).toBe(METAR.slice(6));
  });

  it('changes nothing when an empty field stays empty', () => {
    const form = parseTac('METAR', short);
    expect(replaceGroup('METAR', form, 'rmk', '').tac).toBe(short);
  });

  it.each([
    ['station', 'tt pp', 'TTPP'],
    ['wind', '10012kt  080v120', '10012KT 080V120'],
    ['rmk', ' a=b', 'A B'],
  ])('cleans what is typed in %s', (id, typed, expected) => {
    expect(cleanValue(id, typed)).toBe(expected);
  });
});
