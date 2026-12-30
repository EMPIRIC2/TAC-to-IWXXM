/**
 * TC-UFB-042 — units of the form fields and groups written as missing.
 * [Corpus: tests TC-UFB-042] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import {
  completed,
  hasUnit,
  inUnit,
  isMissing,
  missingText,
  unitOf,
  type TacUnits,
  type UnitField,
} from './units';

const KT: TacUnits = { wind: 'KT', vis: 'M', qnh: 'Q' };
const SM: TacUnits = { wind: 'MPS', vis: 'SM', qnh: 'A' };

describe('AC16 units', () => {
  it.each<[UnitField, string, string, string | null]>([
    ['wind', '10012KT', 'MPS', '10006MPS'],
    ['wind', '10018G30KT 080V120', 'MPS', '10009G15MPS 080V120'],
    ['wind', '100P99KT', 'MPS', '100P51MPS'],
    ['wind', '10006MPS', 'KT', '10012KT'],
    ['wind', '10012KT', 'KT', '10012KT'],
    ['wind', '1012', 'MPS', '1012'],
    ['wind', '/////KT', 'MPS', '/////MPS'],
    ['vis', '4000', 'SM', '2 1/2SM'],
    ['vis', '0200', 'SM', '1/4SM'],
    ['vis', '8000', 'SM', '5SM'],
    ['vis', '1600', 'SM', '1SM'],
    ['vis', '9999', 'SM', null],
    ['vis', '4000 2000NE', 'SM', null],
    ['vis', '10SM', 'M', '9999'],
    ['vis', '1 1/2SM', 'M', '2400'],
    ['vis', '1/4SM', 'M', '0400'],
    ['vis', '5SM', 'M', '8000'],
    ['vis', 'P6SM', 'M', null],
    ['vis', 'CAVOK', 'SM', 'CAVOK'],
    ['qnh', 'Q1013', 'A', 'A2991'],
    ['qnh', 'A2992', 'Q', 'Q1013'],
    ['qnh', 'Q0998', 'A', 'A2947'],
    ['qnh', 'A2947', 'Q', 'Q0998'],
    ['qnh', 'Q10', 'A', 'Q10'],
    ['qnh', 'Q////', 'A', 'A////'],
  ])('writes %s %s in %s as %s', (name, text, unit, expected) => {
    expect(inUnit(name, text, unit)).toBe(expected);
  });

  it('gives the same pressure on the way back', () => {
    for (let hpa = 850; hpa <= 1100; hpa += 1) {
      const text = `Q${String(hpa).padStart(4, '0')}`;
      expect(inUnit('qnh', inUnit('qnh', text, 'A') as string, 'Q')).toBe(text);
    }
  });

  it('has a unit for three fields only', () => {
    expect(['wind', 'vis', 'qnh', 'temp'].filter(hasUnit)).toEqual([
      'wind',
      'vis',
      'qnh',
    ]);
  });

  it('says when a value has no unit', () => {
    expect(unitOf('vis', 'CAVOK')).toBeNull();
  });

  it.each([
    ['wind', '10012', KT, '10012KT'],
    ['wind', 'VRB02G12', SM, 'VRB02G12MPS'],
    ['0.wind', '10012 ', KT, '10012KT'],
    ['qnh', '1013', KT, 'Q1013'],
    ['qnh', '2992', SM, 'A2992'],
    ['vis', '1 1/2', SM, '1 1/2SM'],
    ['vis', '10', KT, '10'],
    ['time', '241200', KT, '241200Z'],
    ['station', 'TTPP', KT, 'TTPP'],
  ])('completes %s %s', (id, typed, units, expected) => {
    expect(completed(id, typed, units)).toBe(expected);
  });
});

describe('AC16 not available', () => {
  it.each([
    ['wind', KT, '/////KT'],
    ['wind', SM, '/////MPS'],
    ['vis', KT, '////'],
    ['cloud', KT, '//////'],
    ['temp', KT, '/////'],
    ['qnh', KT, 'Q////'],
    ['qnh', SM, 'A////'],
  ])('writes %s as missing', (name, units, expected) => {
    expect(missingText(name, units)).toBe(expected);
    expect(isMissing(expected)).toBe(true);
  });

  it('has no missing text for an optional group', () => {
    expect(missingText('rmk', KT)).toBeNull();
    expect(isMissing('10012KT')).toBe(false);
  });
});
