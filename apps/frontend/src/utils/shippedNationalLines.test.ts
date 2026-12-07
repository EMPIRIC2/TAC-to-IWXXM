/**
 * Shipped national line guard (#1803). The API serves ICAO only; stored
 * US_FAA_NWS / CA_ECCC ids must fall back to the ICAO line.
 */

import { describe, expect, it } from 'vitest';

import { defaultLibraryId } from './libraryIds';
import {
  coerceShippedLibraryIds,
  DEFAULT_SHIPPED_NATIONAL_LINE,
  isShippedNationalLine,
  isShippedSemanticProfile,
  nationalLineFromLibraryId,
  SHIPPED_NATIONAL_LINES,
} from './shippedNationalLines';

describe('shippedNationalLines (#1803)', () => {
  it('ships the ICAO baseline only', () => {
    expect([...SHIPPED_NATIONAL_LINES]).toEqual(['ICAO_2025']);
    expect(DEFAULT_SHIPPED_NATIONAL_LINE).toBe('ICAO_2025');
  });

  it('recognises shipped lines in any casing', () => {
    expect(isShippedNationalLine('ICAO_2025')).toBe(true);
    expect(isShippedNationalLine(' icao-2025 ')).toBe(true);
    expect(isShippedNationalLine('US_FAA_NWS')).toBe(false);
    expect(isShippedNationalLine('CA_ECCC')).toBe(false);
  });

  it('treats empty, canonical, and legacy ICAO alias profiles as shipped', () => {
    expect(isShippedSemanticProfile(undefined)).toBe(true);
    expect(isShippedSemanticProfile('')).toBe(true);
    expect(isShippedSemanticProfile('ICAO_2025')).toBe(true);
    expect(isShippedSemanticProfile('annex3')).toBe(true);
    expect(isShippedSemanticProfile('US_FAA_NWS')).toBe(false);
    expect(isShippedSemanticProfile('iwxxm_us')).toBe(false);
    expect(isShippedSemanticProfile('ca_eccc')).toBe(false);
  });

  it('extracts the national line from first-party ids only', () => {
    expect(nationalLineFromLibraryId('LIB.CONVERSION.US_FAA_NWS')).toBe('US_FAA_NWS');
    expect(nationalLineFromLibraryId('LIB.TAC_VALIDATION.ICAO_2025')).toBe('ICAO_2025');
    expect(nationalLineFromLibraryId('custom-asset')).toBeUndefined();
    expect(nationalLineFromLibraryId('LIB.CONVERSION')).toBeUndefined();
  });

  it('moves unshipped first-party ids to the ICAO line and keeps custom ids', () => {
    const result = coerceShippedLibraryIds({
      conversionLibraryId: defaultLibraryId('conversion', 'US_FAA_NWS'),
      tacValidationLibraryId: defaultLibraryId('tac_validation', 'ICAO_2025'),
      iwxxmValidationLibraryId: 'custom-asset',
      disseminationLibraryId: '',
      decodingLibraryId: defaultLibraryId('decoding', 'CA_ECCC'),
    });
    expect(result.coerced).toBe(true);
    expect(result.libraryIds).toEqual({
      conversionLibraryId: defaultLibraryId('conversion', 'ICAO_2025'),
      tacValidationLibraryId: defaultLibraryId('tac_validation', 'ICAO_2025'),
      iwxxmValidationLibraryId: 'custom-asset',
      disseminationLibraryId: '',
      decodingLibraryId: defaultLibraryId('decoding', 'ICAO_2025'),
    });
  });

  it('reports no change for a shipped or partial set', () => {
    const shipped = coerceShippedLibraryIds({
      conversionLibraryId: defaultLibraryId('conversion', 'ICAO_2025'),
    });
    expect(shipped.coerced).toBe(false);
    expect(shipped.libraryIds).toEqual({
      conversionLibraryId: defaultLibraryId('conversion', 'ICAO_2025'),
    });
    expect(coerceShippedLibraryIds({})).toEqual({ libraryIds: {}, coerced: false });
  });
});
