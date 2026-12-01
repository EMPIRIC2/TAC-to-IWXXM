import { describe, expect, it } from 'vitest';

import {
  MULTI_TAC_DELINEATOR,
  MULTI_TAC_EMPTY_SEGMENT,
  MULTI_TAC_MISSING_DELINEATOR,
  multiTacBulletins,
  splitOnMultiTacDelineator,
  validateMultiTacInput,
} from './multiTacDelineator';

const METAR_A = 'METAR TTPP 080700Z 00000KT 9999 FEW015 27/24 Q1013 NOSIG=';
const METAR_B = 'METAR TKPK 081200Z 09010KT 9999 SCT018 30/24 Q1012 NOSIG=';

describe('multiTacDelineator', () => {
  it('M off: no validation; bulletins stay single buffer', () => {
    const two = `${METAR_A}\n${METAR_B}`;
    expect(validateMultiTacInput(two, false)).toBeNull();
    expect(multiTacBulletins(two, false)).toEqual([two]);
  });

  it('V+: toggle on with delineator accepts two bulletins', () => {
    const text = `${METAR_A}\n${MULTI_TAC_DELINEATOR}\n${METAR_B}`;
    expect(validateMultiTacInput(text, true)).toBeNull();
    expect(multiTacBulletins(text, true)).toEqual([METAR_A, METAR_B]);
  });

  it('V−: toggle on without delineator between two METARs fails', () => {
    const text = `${METAR_A}\n${METAR_B}`;
    expect(validateMultiTacInput(text, true)).toBe(MULTI_TAC_MISSING_DELINEATOR);
  });

  it('F: empty segment around delineator fails', () => {
    const text = `${METAR_A}\n${MULTI_TAC_DELINEATOR}\n${MULTI_TAC_DELINEATOR}\n${METAR_B}`;
    expect(validateMultiTacInput(text, true)).toBe(MULTI_TAC_EMPTY_SEGMENT);
  });

  it('S: splitOnMultiTacDelineator keeps delineator lines out of bodies', () => {
    const parts = splitOnMultiTacDelineator(`one\n${MULTI_TAC_DELINEATOR}\ntwo`);
    expect(parts).toEqual(['one', 'two']);
  });

  it('S: single report with mode on still passes', () => {
    expect(validateMultiTacInput(METAR_A, true)).toBeNull();
    expect(multiTacBulletins(METAR_A, true)).toEqual([METAR_A]);
  });
});
