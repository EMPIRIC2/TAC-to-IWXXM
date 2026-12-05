/**
 * EV-ahl-multifile-operator: convertBulletin sends ahl (S / V+).
 *
 * [Corpus: api §convert-bulletin]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertBulletin } from './apiConvert';

describe('convertBulletin ahl field', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('S / V+: appends ahl on multipart when provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        bulletin_meta: {
          ahl: 'SAUS31 KZNY 121200',
          report_count: 1,
          tt: 'SA',
          aa: 'US',
          cccc: 'KZNY',
          yygggg: '121200',
          bbb: null,
        },
        results: [],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await convertBulletin({
      product: 'METAR',
      manualText: 'METAR KJFK 121151Z=',
      ahl: 'saus31 kzny 121200',
    });

    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get('ahl')).toBe('SAUS31 KZNY 121200');
  });

  it('S: omits ahl when blank', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        bulletin_meta: {
          ahl: 'SAUS31 KZNY 121200',
          report_count: 0,
          tt: 'SA',
          aa: 'US',
          cccc: 'KZNY',
          yygggg: '121200',
        },
        results: [],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await convertBulletin({
      product: 'METAR',
      manualText: 'SAUS31 KZNY 121200\nMETAR KJFK=',
      ahl: '  ',
    });

    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get('ahl')).toBeNull();
  });
});
