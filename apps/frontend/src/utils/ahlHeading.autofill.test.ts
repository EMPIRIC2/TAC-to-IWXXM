/**
 * EV-ahl-autofill: inferOperatorAhlHeading + peel (matrix).
 *
 * [Corpus: domain §AHL]
 */

import { describe, expect, it } from 'vitest';

import {
  inferOperatorAhlHeading,
  parseOperatorAhlHeading,
  peelAhlShapedOpeningLine,
  tacTextForOperatorAhl,
} from './ahlHeading';

const SPECI_BODY = 'SPECI SYCJ 261029Z VRB02KT 3000 BR FEW014 25/24 Q1012 NOSIG=';

describe('ahlHeading autofill', () => {
  it('S / V+: infers from first valid AHL line', () => {
    const inferred = inferOperatorAhlHeading(`SAGY31 SYCJ 261029\n${SPECI_BODY}`);
    expect(inferred?.ahl).toBe('SAGY31 SYCJ 261029');
  });

  it('S / V+: builds from bulletinId + issuingCenter + observation time', () => {
    const inferred = inferOperatorAhlHeading(SPECI_BODY, {
      bulletinId: 'SAGY31',
      issuingCenter: 'SYCJ',
    });
    expect(inferred?.ahl).toBe('SAGY31 SYCJ 261029');
  });

  it('V-: returns null without enough context', () => {
    expect(inferOperatorAhlHeading('NOT TAC', { bulletinId: 'SAGY31' })).toBeNull();
  });

  it('V-: inferOperatorAhlHeading returns null for whitespace-only TAC', () => {
    expect(inferOperatorAhlHeading('  \n  ')).toBeNull();
  });

  it('M: peel removes AHL-shaped invalid opener', () => {
    const peeled = peelAhlShapedOpeningLine(`SAUS31 KZNY 12120\n${SPECI_BODY}`);
    expect(peeled.startsWith('SPECI')).toBe(true);
  });

  it('M / V+: tacTextForOperatorAhl prefixes headerless body', () => {
    const combined = tacTextForOperatorAhl(SPECI_BODY, 'SAGY31 SYCJ 261029');
    expect(parseOperatorAhlHeading(combined.split('\n')[0]!)?.ahl).toBe(
      'SAGY31 SYCJ 261029',
    );
    expect(combined).toContain('SPECI SYCJ');
  });

  it('V-: tacTextForOperatorAhl leaves TAC when heading is invalid', () => {
    expect(tacTextForOperatorAhl(SPECI_BODY, 'NOT-AHL')).toBe(SPECI_BODY);
  });

  it('M: tacTextForOperatorAhl returns heading only when body peels empty', () => {
    expect(tacTextForOperatorAhl('SAUS31 KZNY 12120', 'SAUS31 KZNY 121200')).toBe(
      'SAUS31 KZNY 121200',
    );
  });

  it('M: tacTextForOperatorAhl keeps peeled body when inner line is valid AHL', () => {
    const stacked = [
      'SAGY31 SYCJ 261029',
      'SAGY32 SYCJ 261030',
      'SPECI SYCJ 261029Z VRB02KT 3000=',
    ].join('\n');
    const expected = 'SAGY32 SYCJ 261030\nSPECI SYCJ 261029Z VRB02KT 3000=';
    expect(tacTextForOperatorAhl(stacked, 'SAGY31 SYCJ 261029')).toBe(expected);
  });

  it('V-: peelAhlShapedOpeningLine leaves whitespace-only paste unchanged', () => {
    expect(peelAhlShapedOpeningLine('  \n  ')).toBe('  \n  ');
  });

  it('V-: peelAhlShapedOpeningLine leaves non-shaped opener unchanged', () => {
    expect(peelAhlShapedOpeningLine(SPECI_BODY)).toBe(SPECI_BODY);
  });
});
