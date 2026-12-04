/**
 * Unit tests for F6.e TAC product auto-detect helpers.
 */
import { describe, expect, it } from 'vitest';
import {
  coerceIwxxmProfile,
  detectTacProduct,
  isConvertProductSelection,
  joinTafLines,
  resolveConvertProduct,
  splitManualEntries,
  startsTafReport,
} from './tacProduct';

describe('detectTacProduct', () => {
  it('detects SPECI before METAR default', () => {
    expect(detectTacProduct('SPECI KJFK 122045Z 18012KT 5SM 15/07 A3005=')).toBe(
      'SPECI',
    );
  });

  it('detects SPECI in a METAR+SPECI bulletin neighbor (R7 / TC-F15-005)', () => {
    const bulletin =
      'METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005=\n' +
      'SPECI KJFK 232045Z 18012KT 5SM BKN015 15/07 A3005=\n';
    // First keyword wins for whole-string detect; callers split reports for per-line identity.
    expect(detectTacProduct(bulletin)).toBe('METAR');
    expect(detectTacProduct(bulletin.split('\n')[1]!)).toBe('SPECI');
  });

  it('detects TAF', () => {
    expect(
      detectTacProduct('TAF KJFK 121730Z 1218/1324 24012KT P6SM SCT040 BKN080'),
    ).toBe('TAF');
  });

  it('defaults to METAR when no keyword', () => {
    expect(detectTacProduct('KJFK 121851Z 24008KT 10SM FEW250')).toBe('METAR');
  });

  it('maps VOLCANIC ASH advisory phrasing to VAA', () => {
    expect(
      detectTacProduct('VOLCANIC ASH ADVISORY\nDTG: 20240923/0130Z\nVAAC: TOKYO\n'),
    ).toBe('VAA');
  });

  it('maps TROPICAL CYCLONE advisory phrasing to TCA', () => {
    expect(detectTacProduct('TROPICAL CYCLONE ADVISORY\nDTG: 20040925/1900Z\n')).toBe(
      'TCA',
    );
  });

  it('honors an explicit defaultProduct when no keyword matches', () => {
    expect(detectTacProduct('KJFK 121851Z 24008KT 10SM FEW250', 'TAF')).toBe('TAF');
  });

  it('falls back to defaultProduct when a matched token is not in TAC_PRODUCTS', () => {
    const includesSpy = vi.spyOn(Array.prototype, 'includes').mockReturnValue(false);
    try {
      expect(detectTacProduct('METAR KJFK 121851Z 24008KT 10SM FEW250', 'TAF')).toBe(
        'TAF',
      );
    } finally {
      includesSpy.mockRestore();
    }
  });
});

describe('resolveConvertProduct', () => {
  it('uses auto-detect when selection is auto', () => {
    expect(resolveConvertProduct('auto', 'SPECI KJFK 122045Z 18012KT 5SM=')).toBe(
      'SPECI',
    );
  });

  it('keeps explicit selection', () => {
    expect(resolveConvertProduct('TAF', 'METAR KJFK 121851Z 24008KT 10SM=')).toBe(
      'TAF',
    );
  });

  it('returns IWXXM when selected (F7.t / #1003)', () => {
    expect(resolveConvertProduct('IWXXM', 'METAR KJFK 121851Z')).toBe('IWXXM');
  });
});

describe('isConvertProductSelection', () => {
  it('accepts auto, TAC products, and IWXXM', () => {
    expect(isConvertProductSelection('auto')).toBe(true);
    expect(isConvertProductSelection('METAR')).toBe(true);
    expect(isConvertProductSelection('IWXXM')).toBe(true);
    expect(isConvertProductSelection('not-a-product')).toBe(false);
  });
});

describe('coerceIwxxmProfile', () => {
  it('maps removed aliases and dropped nationals to ICAO_2025 (M1 / #1025)', () => {
    expect(coerceIwxxmProfile('annex3')).toBe('ICAO_2025');
    expect(coerceIwxxmProfile('ICAO_2025')).toBe('ICAO_2025');
    expect(coerceIwxxmProfile('iwxxm_us')).toBe('ICAO_2025');
    expect(coerceIwxxmProfile('ca_eccc')).toBe('ICAO_2025');
    expect(coerceIwxxmProfile('CA_ECCC')).toBe('ICAO_2025');
  });

  it('falls back to ICAO_2025 for unknown values', () => {
    expect(coerceIwxxmProfile('GLOBAL_AFS')).toBe('ICAO_2025');
    expect(coerceIwxxmProfile(null)).toBe('ICAO_2025');
  });
});

describe('splitManualEntries', () => {
  it('returns no entries for empty or whitespace-only buffers', () => {
    expect(splitManualEntries('', 'METAR')).toEqual([]);
    expect(splitManualEntries('  \n\t  ', 'SIGMET')).toEqual([]);
    expect(splitManualEntries('  \n  ', 'METAR')).toEqual([]);
  });

  it('splits METAR-style products one entry per non-empty line', () => {
    expect(splitManualEntries('METAR A\n\n METAR B ', 'METAR')).toEqual([
      'METAR A',
      'METAR B',
    ]);
  });

  it('keeps SIGMET multi-line report as a single document', () => {
    const sigmet =
      'YUDD SIGMET 2 VALID 101200/101600 YUSO-\n' +
      'YUDD SHANLON FIR/UIR OBSC TS FCST S OF N54 AND E OF W012 TOP FL390 MOV E 20KT WKN=\n';
    expect(splitManualEntries(sigmet, 'SIGMET')).toEqual([sigmet.trim()]);
  });

  it('keeps AIRMET multi-line report as a single document', () => {
    const airmet =
      'YUDD AIRMET 1 VALID 101200/101600 YUSO-\n' +
      'YUDD SHANLON FIR/UIR ISOL TS FCST N OF S50 TOP FL350 MOV E 20KT WKN=\n';
    expect(splitManualEntries(airmet, 'AIRMET')).toEqual([airmet.trim()]);
  });

  it('keeps VAA multi-line advisory as a single document', () => {
    const vaa = 'VA ADVISORY\nDTG: 20240923/0130Z\nVAAC: TOKYO\n';
    expect(splitManualEntries(vaa, 'VAA')).toEqual([vaa.trim()]);
  });

  it('keeps TCA multi-line advisory as a single document', () => {
    const tca = 'TC ADVISORY\nDTG: 20040925/1900Z\nMAX WIND: 22MPS\n';
    expect(splitManualEntries(tca, 'TCA')).toEqual([tca.trim()]);
  });

  it('detects SWXA from SWX ADVISORY', () => {
    expect(detectTacProduct('SWX ADVISORY\nDTG: 20201108/0100Z\nSWXC: DONLON\n')).toBe(
      'SWXA',
    );
  });

  it('detects VONA from VONA header', () => {
    expect(
      detectTacProduct('VONA\nDTG: 20240216/0130Z\nVOLCANO: KARYMSKY 300130\n'),
    ).toBe('VONA');
  });

  it('keeps VONA multi-line notice as a single document', () => {
    const vona = 'VONA\nDTG: 20240216/0130Z\nVOLCANO: KARYMSKY 300130\n';
    expect(splitManualEntries(vona, 'VONA')).toEqual([vona.trim()]);
  });

  it('keeps SWXA multi-line advisory as a single document', () => {
    const swxa = 'SWX ADVISORY\nDTG: 20201108/0100Z\nSWXC: DONLON\n';
    expect(splitManualEntries(swxa, 'SWXA')).toEqual([swxa.trim()]);
  });

  it('keeps IWXXM XML as a single document (F7.t)', () => {
    const xml =
      '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2">\n<ok/>\n</iwxxm:METAR>';
    expect(splitManualEntries(xml, 'IWXXM')).toEqual([xml.trim()]);
  });

  it('joins Belize-shaped multiline TAF continuation lines into one entry', () => {
    const belize = [
      'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023',
      'PROB30 TEMPO 3018/3021 TS FEW012CB',
      'PROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
    ].join('\n');
    expect(startsTafReport('TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023')).toBe(
      true,
    );
    expect(startsTafReport('PROB30 TEMPO 3018/3021 TS FEW012CB')).toBe(false);
    expect(joinTafLines(belize.split('\n'))).toEqual([
      'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 PROB30 TEMPO 3018/3021 TS FEW012CB PROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
    ]);
    expect(splitManualEntries(belize, 'TAF')).toEqual([
      'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 PROB30 TEMPO 3018/3021 TS FEW012CB PROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
    ]);
  });

  it('skips blank lines inside joinTafLines (direct helper path)', () => {
    // splitManualEntries filters blanks first; cover joinTafLines empty-line continue.
    expect(
      joinTafLines([
        '',
        'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023',
        '   ',
        '',
        'PROB30 TEMPO 3018/3021 TS FEW012CB=',
      ]),
    ).toEqual([
      'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 PROB30 TEMPO 3018/3021 TS FEW012CB=',
    ]);
  });

  it('keeps a second TAF station separate after joining continuations', () => {
    const two = [
      'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023',
      'PROB30 TEMPO 3018/3021 TS FEW012CB=',
      'TAF MKJP 081700Z 0818/0918 09012KT 9999 SCT018',
      'BECMG 0902/0904 14008KT=',
    ].join('\n');
    const joined = splitManualEntries(two, 'taf');
    expect(joined).toHaveLength(2);
    expect(joined[0]).toContain('MZBZ');
    expect(joined[0]).toContain('PROB30 TEMPO');
    expect(joined[1]).toContain('MKJP');
    expect(joined[1]).toContain('BECMG');
  });
});
