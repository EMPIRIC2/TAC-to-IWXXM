import { describe, it, expect } from 'vitest';
import { buildWorkSessionPayload, extractSessionTitle } from './workSessionPayload';

describe('workSessionPayload', () => {
  it('extracts ICAO from METAR for default title', () => {
    expect(extractSessionTitle('METAR KJFK 121251Z 18012KT')).toMatch(/^KJFK · /);
  });

  it('falls back to TAC label when ICAO cannot be parsed', () => {
    expect(extractSessionTitle('free text without icao')).toMatch(/^TAC · /);
  });

  it('builds API payload with status override and resolved product', () => {
    const payload = buildWorkSessionPayload(
      {
        manualInput: 'METAR EGLL 121200Z',
        pendingFiles: [{ name: 'a.txt', content: 'METAR' }],
        convertedFiles: [],
        conversionLog: { errors: ['x'], issues: [] },
        conversionParams: { iwxxmVersion: '2025-2', product: 'TAF' },
      },
      { status: 'wip' },
    );
    expect(payload.status).toBe('wip');
    expect(payload.product).toBe('taf');
    expect(payload.errors).toEqual(['x']);
    expect(payload.pending_files).toHaveLength(1);
  });

  it('includes kv upload key when provided', () => {
    const payload = buildWorkSessionPayload(
      {
        manualInput: 'METAR',
        pendingFiles: [],
        convertedFiles: [],
        conversionLog: null,
        conversionParams: {},
      },
      { kvUploadKey: 'kv-123' },
    );
    expect(payload.kv_upload_key).toBe('kv-123');
  });

  it('persists manual line metadata in converted_results', () => {
    const payload = buildWorkSessionPayload({
      manualInput: '',
      pendingFiles: [],
      convertedFiles: [
        {
          originalName: 'manual_input_1.txt',
          originalContent: 'METAR ONE',
          convertedContent: '<iwxxm/>',
          manualLineIndex: 1,
          manualLineTotal: 2,
        },
      ],
      conversionLog: null,
      conversionParams: {},
    });
    expect(payload.converted_results?.[0]).toMatchObject({
      manual_line_index: 1,
      manual_line_total: 2,
    });
  });

  it('keeps VONA, and falls back to metar for a type History does not have', () => {
    const productOf = (product: string) =>
      buildWorkSessionPayload({
        manualInput: 'VONA\nDTG: 20240216/0130Z\nVOLCANO: KARYMSKY\n',
        pendingFiles: [],
        convertedFiles: [],
        conversionLog: null,
        conversionParams: { product },
      }).product;
    expect(productOf('auto')).toBe('vona');
    expect(productOf('OTHER')).toBe('metar');
  });

  it('persists export_context on converted_results for metadata sidecars', () => {
    const exportContext = {
      product: 'METAR',
      iwxxmVersion: '2025-2',
      conversionLibraryId: 'LIB.CONVERSION.ICAO_2025',
      tacValidationLibraryId: 'LIB.TAC_VALIDATION.ICAO_2025',
      iwxxmValidationLibraryId: 'LIB.IWXXM_VALIDATION.ICAO_2025',
      disseminationLibraryId: 'LIB.DISSEMINATION.ICAO_2025',
      decodingLibraryId: 'LIB.DECODING.ICAO_2025',
    };
    const payload = buildWorkSessionPayload({
      manualInput: 'METAR KJFK 121251Z ...',
      pendingFiles: [],
      convertedFiles: [
        {
          originalName: 'out.xml',
          originalContent: 'METAR KJFK 121251Z ...',
          convertedContent: '<iwxxm/>',
          convertedAt: 1_700_000_000_000,
          exportContext,
        },
      ],
      conversionLog: null,
      conversionParams: { product: 'METAR' },
    });
    expect(payload.converted_results?.[0]?.export_context).toEqual(exportContext);
    expect(payload.converted_results?.[0]?.converted_at).toBe(1_700_000_000_000);
  });
});
