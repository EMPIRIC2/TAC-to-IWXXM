/**
 * TC-UFB-042 — fields that the form shows, adds and takes out.
 * [Corpus: tests TC-UFB-042] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { dropKind, forecastLines, nextBox, observationLines } from './layout';
import { parseTac } from './parse';

const NONE = { open: [], hidden: [] };
const METAR = 'METAR TTPP 241200Z 10012KT 9999 FEW018 SCT030 29/24 Q1013=';
const TAF =
  'TAF TTPP 241130Z 2412/2512 09012KT CAVOK TEMPO 2414/2418 4000 SHRA BKN014=';
const metar = (tac: string) => parseTac('METAR', tac);
const taf = parseTac('TAF', TAF);

describe('AC16 fields of a METAR', () => {
  it('shows the usual fields and offers the others', () => {
    expect(observationLines(metar(METAR), NONE)).toEqual({
      lines: [
        ['station', 'time', 'wind', 'vis'],
        ['wx#0', 'cloud#0', 'cloud#1'],
        ['temp', 'qnh', 'trend'],
      ],
      adds: ['rvr#0', 'recent', 'shear', 'rmk'],
    });
  });

  it('shows what the operator opened and not what was taken out', () => {
    const choices = { open: ['rvr#0', 'rmk', 'cloud#2'], hidden: ['wx', 'trend'] };
    expect(observationLines(metar(METAR), choices)).toEqual({
      lines: [
        ['station', 'time', 'wind', 'vis'],
        ['rvr#0'],
        ['cloud#0', 'cloud#1', 'cloud#2'],
        ['temp', 'qnh', 'rmk'],
      ],
      adds: ['wx#0', 'recent', 'shear', 'trend'],
    });
  });

  it('has no weather and cloud with CAVOK', () => {
    const { lines, adds } = observationLines(metar('METAR TTPP CAVOK='), NONE);
    expect(lines.flat()).toEqual([
      'station',
      'time',
      'wind',
      'vis',
      'temp',
      'qnh',
      'trend',
    ]);
    expect(adds).not.toContain('wx#0');
  });

  it('has only the heading of a missing report', () => {
    expect(observationLines(metar('METAR TTPP 241200Z NIL='), NONE)).toEqual({
      lines: [['station', 'time']],
      adds: [],
    });
  });
});

describe('AC17 fields of a TAF', () => {
  it('shows the base forecast and each change', () => {
    expect(forecastLines(taf, NONE, -1)).toEqual({
      lines: [['wind', 'vis']],
      adds: [],
    });
    expect(forecastLines(taf, { open: [], hidden: ['0.wind'] }, 0)).toEqual({
      lines: [
        ['0.kind', '0.period', '0.vis'],
        ['0.wx#0', '0.cloud#0'],
      ],
      adds: ['0.wind'],
    });
  });
});

describe('AC16 what a field offers', () => {
  it.each([
    ['wind', 'missing'],
    ['cloud#1', 'remove'],
    ['wx#0', 'remove'],
    ['rmk', 'remove'],
    ['station', null],
  ])('of a METAR: %s', (id, expected) => {
    expect(dropKind('METAR', metar(METAR), id)).toBe(expected);
  });

  it.each([
    ['wind', null],
    ['wx#0', 'remove'],
    ['cloud#0', null],
    ['0.wind', 'remove'],
    ['0.cloud#0', 'remove'],
    ['0.period', null],
  ])('of a TAF: %s', (id, expected) => {
    expect(dropKind('TAF', taf, id)).toBe(expected);
  });

  it.each([
    ['wx', 3],
    ['cloud', 6],
    ['rvr', 4],
  ])('allows %s %i times', (name, limit) => {
    const group = { wx: 'BR', cloud: 'FEW018', rvr: 'R10/1200' }[name] as string;
    const report = (count: number) =>
      metar(`METAR ${Array.from({ length: count }, () => group).join(' ')}=`);
    expect(nextBox(report(limit - 1), `${name}#0`)).toBe(`${name}#${limit - 1}`);
    expect(nextBox(report(limit), `${name}#0`)).toBeNull();
    expect(nextBox(report(0), `${name}#0`)).toBeNull();
  });

  it('has no next box for a field that comes once', () => {
    expect(nextBox(metar(METAR), 'wind')).toBeNull();
  });
});
