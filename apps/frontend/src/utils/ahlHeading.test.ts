/**
 * EV-ahl-multifile-operator: AHL heading helpers (green/red).
 *
 * [Corpus: domain §AHL] [Corpus: evolve-auto test-matrix]
 */
import { describe, expect, it } from 'vitest';
import {
  AHL_HEADING_INVALID,
  ahlConvertPreflight,
  ahlFitsProduct,
  ahlHeadingFieldError,
  inferOperatorAhlHeading,
  parseOperatorAhlHeading,
} from './ahlHeading';

describe('ahlHeading', () => {
  it('S / V+: parses valid AHL and syncs bulletinId / issuingCenter', () => {
    const parsed = parseOperatorAhlHeading('saus31 kzny 121200');
    expect(parsed).toEqual({
      ahl: 'SAUS31 KZNY 121200',
      bulletinId: 'SAUS31',
      issuingCenter: 'KZNY',
      yygggg: '121200',
      bbb: null,
    });
    expect(ahlHeadingFieldError('SAUS31 KZNY 121200')).toBeNull();
  });

  it('S / V+: accepts optional BBB', () => {
    const parsed = parseOperatorAhlHeading('SAUS31 KZNY 121200 CCA');
    expect(parsed?.bbb).toBe('CCA');
    expect(parsed?.ahl).toBe('SAUS31 KZNY 121200 CCA');
  });

  it('V-: rejects malformed AHL', () => {
    expect(parseOperatorAhlHeading('NOT-AN-AHL')).toBeNull();
    expect(ahlHeadingFieldError('NOT-AN-AHL')).toBe(AHL_HEADING_INVALID);
  });

  it('V+: empty field is not an error', () => {
    expect(parseOperatorAhlHeading('')).toBeNull();
    expect(ahlHeadingFieldError('')).toBeNull();
    expect(ahlHeadingFieldError('   ')).toBeNull();
    expect(ahlConvertPreflight('')).toBeNull();
    expect(ahlConvertPreflight(undefined)).toBeNull();
  });

  it('V-: ahlConvertPreflight returns INVALID_AHL', () => {
    expect(ahlConvertPreflight('BAD')).toEqual({
      message: AHL_HEADING_INVALID,
      code: 'INVALID_AHL',
    });
  });

  // BUG-2026-12-08: a heading must carry a data type the product accepts.
  it('R: ahlFitsProduct mirrors the server product table', () => {
    expect(ahlFitsProduct('SACA31 TTPP 081200', 'METAR')).toBe(true);
    expect(ahlFitsProduct('SACA31 TTPP 081200', 'taf')).toBe(false);
    expect(ahlFitsProduct('FTCA31', 'TAF')).toBe(true);
    expect(ahlFitsProduct('SAGY31', 'SPECI')).toBe(true);
    expect(ahlFitsProduct('SACA31', 'auto')).toBe(true);
    expect(ahlFitsProduct('SACA31', undefined)).toBe(true);
  });

  it('R: context ids do not head a TAC of another product', () => {
    const taf = 'TAF YUDO 151800Z 1600/1618 13005MPS 9000 BKN020=';
    const ctx = { bulletinId: 'SAAA00', issuingCenter: 'TTPP' };
    expect(inferOperatorAhlHeading(taf, { ...ctx, product: 'TAF' })).toBeNull();
    expect(
      inferOperatorAhlHeading(taf, { ...ctx, bulletinId: 'FTCA31', product: 'TAF' })
        ?.ahl,
    ).toBe('FTCA31 TTPP 151800');
  });
});
