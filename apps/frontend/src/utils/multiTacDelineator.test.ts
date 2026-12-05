import { describe, expect, it } from 'vitest';

import {
  MULTI_TAC_DELINEATOR,
  MULTI_TAC_EMPTY_SEGMENT,
  MULTI_TAC_MISSING_DELINEATOR,
  multiTacBulletins,
  multiTacConvertFiles,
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

  it('V+: empty text with mode on is accepted', () => {
    expect(validateMultiTacInput('   ', true)).toBeNull();
  });

  it('S: multiTacConvertFiles expands two bulletins in tac mode', () => {
    const text = `${METAR_A}\n${MULTI_TAC_DELINEATOR}\n${METAR_B}`;
    const expanded = multiTacConvertFiles(text, true, 'tac');
    expect(expanded.clearManual).toBe(true);
    expect(expanded.files).toHaveLength(2);
  });

  it('S: multiTacConvertFiles expands in ahl_bulletin mode', () => {
    const text = `${METAR_A}\n${MULTI_TAC_DELINEATOR}\n${METAR_B}`;
    const expanded = multiTacConvertFiles(text, true, 'ahl_bulletin');
    expect(expanded.clearManual).toBe(true);
    expect(expanded.files).toHaveLength(2);
  });

  it('M: multiTacConvertFiles no-ops when mode off or single bulletin', () => {
    expect(multiTacConvertFiles(METAR_A, false, 'tac')).toEqual({
      files: [],
      clearManual: false,
    });
    expect(multiTacConvertFiles(METAR_A, true, 'tac')).toEqual({
      files: [],
      clearManual: false,
    });
  });

  it('V−: missing delineator inside a segment after split still fails', () => {
    const text = `${METAR_A}\n${MULTI_TAC_DELINEATOR}\n${METAR_A}\n${METAR_B}`;
    expect(validateMultiTacInput(text, true)).toBe(MULTI_TAC_MISSING_DELINEATOR);
  });

  it('S: blank text yields no bulletins for both modes', () => {
    expect(multiTacBulletins('   \n', true)).toEqual([]);
    expect(multiTacBulletins('   ', false)).toEqual([]);
  });

  it('S: segment without product starts validates as single empty-product buffer', () => {
    expect(validateMultiTacInput('NOSIG=', true)).toBeNull();
  });
});
