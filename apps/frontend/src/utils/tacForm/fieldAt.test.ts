/**
 * Field that Fix opens.
 * [Corpus: tests TC-UFB-074] [Corpus: fr FR-111]
 */
import { describe, expect, it } from 'vitest';

import { fieldAt } from './fieldAt';

const METAR = 'METAR TTPP 241200Z 10012KT 9999 FEW01 29/24 Q1013 RMK HZY=';
const at = (text: string, code: string | null = null) => ({
  code,
  start: METAR.indexOf(text),
});

describe('AC26 field of a stop point', () => {
  it('finds the field that holds the place, with the word of its group', () => {
    expect(fieldAt('METAR', METAR, at('FEW01', 'INVALID_CLOUD_TOKEN'))).toBe('cloud#0');
    expect(fieldAt('METAR', METAR, at('RMK'))).toBe('rmk');
  });

  it('opens the field of a group that is missing', () => {
    const stop = { code: 'MISSING_CCCC', start: 6 };
    expect(fieldAt('METAR', 'METAR 241200Z=', stop)).toBe('station');
    expect(fieldAt('METAR', METAR, { ...stop, start: 6 })).toBe('station');
    const validity = { code: 'MISSING_VALIDITY', start: 0 };
    expect(fieldAt('TAF', 'TAF TTPP 241130Z=', validity)).toBe('valid');
  });

  it('has no field for the type word or for a group that is kept as typed', () => {
    expect(fieldAt('METAR', METAR, at('METAR'))).toBeNull();
    const odd = 'METAR TTPP 241200Z ABC123=';
    expect(fieldAt('METAR', odd, { code: null, start: 19 })).toBeNull();
  });
});
