/**
 * Report files for Convert: types, size, gzip, empty files and IWXXM documents;
 * and the downloads (one file, ZIP, copy).
 * [Corpus: fr FR-085] [Corpus: tests TC-UIR-217]
 */
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sampleReport } from '@/test/workSamples';
import * as api from './api';
import {
  MAX_UPLOAD_BYTES,
  UploadError,
  productOfXml,
  readReportFile,
} from './convertUpload';
import {
  copyReportXml,
  downloadReportXml,
  downloadReportsZip,
  xmlFileName,
} from './workDownloads';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const gunzip = vi.hoisted(() => ({ inflateGzipToText: vi.fn() }));
vi.mock('./gunzip', async (original) => ({
  ...(await original<typeof import('./gunzip')>()),
  inflateGzipToText: gunzip.inflateGzipToText,
}));

describe('readReportFile', () => {
  it('reads TAC text and IWXXM documents', async () => {
    await expect(
      readReportFile(new File(['METAR TTPP 111800Z='], 'r.tac')),
    ).resolves.toEqual({
      kind: 'tac',
      text: 'METAR TTPP 111800Z=',
      name: 'r.tac',
    });
    const xml =
      '<?xml version="1.0"?><iwxxm:TAF xmlns:iwxxm="http://icao.int/iwxxm/2025-2"/>';
    await expect(readReportFile(new File([xml], 'r.xml'))).resolves.toMatchObject({
      kind: 'iwxxm',
    });
  });

  it('inflates .gz files and drops the .gz ending', async () => {
    gunzip.inflateGzipToText.mockResolvedValueOnce('TAF TTPP 111700Z=');
    const read = await readReportFile(new File(['gz'], 'TAF.txt.gz'));
    expect(read).toEqual({ kind: 'tac', text: 'TAF TTPP 111700Z=', name: 'TAF.txt' });
  });

  it('refuses other types, big, unreadable, inflated-too-big and empty files', async () => {
    await expect(readReportFile(new File(['x'], 'r.pdf'))).rejects.toThrow(
      'This file type is not accepted',
    );
    const big = new File(['x'], 'r.txt');
    Object.defineProperty(big, 'size', { value: MAX_UPLOAD_BYTES + 1 });
    await expect(readReportFile(big)).rejects.toThrow('larger than 1 MB');
    gunzip.inflateGzipToText.mockRejectedValueOnce(new Error('bad gzip'));
    await expect(readReportFile(new File(['not gzip'], 'r.gz'))).rejects.toThrow(
      'could not be read',
    );
    gunzip.inflateGzipToText.mockResolvedValueOnce('x'.repeat(MAX_UPLOAD_BYTES + 10));
    await expect(readReportFile(new File(['bomb'], 'r.gz'))).rejects.toThrow(
      'larger than 1 MB',
    );
    await expect(readReportFile(new File(['   '], 'r.txt'))).rejects.toBeInstanceOf(
      UploadError,
    );
  });

  it('names the report type of an IWXXM document', () => {
    expect(productOfXml('<iwxxm:SPECI gml:id="x">')).toBe('SPECI');
    expect(productOfXml('<iwxxm:METAR>')).toBe('METAR');
    expect(productOfXml('<iwxxm:VolcanicAshAdvisory>')).toBe('VAA');
    expect(productOfXml('<iwxxm:SIGMET>')).toBe('SIGMET');
  });
});

describe('downloads', () => {
  it('names and saves one IWXXM file, and skips a report without one', () => {
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    expect(xmlFileName({ outputName: 'a/b' })).toMatch(/\.xml$/);
    expect(xmlFileName({ outputName: '' })).toBe('manual_input.xml');
    downloadReportXml(sampleReport('a'));
    expect(save).toHaveBeenCalledWith(expect.any(Blob), 'METARTTP.xml');
    save.mockClear();
    downloadReportXml(sampleReport('b', { xml: null }));
    expect(save).not.toHaveBeenCalled();
  });

  it('zips every IWXXM file with unique names', async () => {
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    await downloadReportsZip(
      [sampleReport('a'), sampleReport('b'), sampleReport('c', { xml: null })],
      new Date('2026-12-18T12:34:00Z'),
    );
    const [blob, name] = save.mock.calls[0]!;
    expect(name).toBe('iwxxm_202612181234.zip');
    const zip = await JSZip.loadAsync(blob as Blob);
    expect(Object.keys(zip.files).sort()).toEqual(['METARTTP.xml', 'METARTTP_2.xml']);
    save.mockClear();
    await downloadReportsZip([sampleReport('c', { xml: null })]);
    expect(save).not.toHaveBeenCalled();
  });

  it('copies the IWXXM text or says it could not', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    expect(await copyReportXml(sampleReport('a'))).toBe(true);
    expect(writeText).toHaveBeenCalledWith('<iwxxm:METAR/>');
    expect(await copyReportXml(sampleReport('b', { xml: null }))).toBe(true);
    writeText.mockRejectedValueOnce(new Error('denied'));
    expect(await copyReportXml(sampleReport('a'))).toBe(false);
  });
});
