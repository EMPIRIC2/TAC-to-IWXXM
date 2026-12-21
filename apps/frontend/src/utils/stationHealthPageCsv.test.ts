/**
 * Station health CSV export and file save.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { station, STATIONS } from '@/test/stationHealthFixtures';
import { csvCell, saveBlob, stationsCsv } from './stationHealthPageCsv';

afterEach(() => vi.restoreAllMocks());

describe('csvCell', () => {
  it('quotes, doubles quotes and defuses formulas', () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(3)).toBe('"3"');
    expect(csvCell(true)).toBe('"true"');
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx']) {
      expect(csvCell(bad).startsWith(`"'`)).toBe(true);
    }
  });
});

describe('stationsCsv', () => {
  it('writes a header and one line per station with all metrics', () => {
    const text = stationsCsv([
      ...STATIONS,
      station('EVIL', { name: '=HYPERLINK("x")', cmo_member: false, top_issue: null }),
    ]);
    const lines = text.trimEnd().split('\r\n');
    expect(lines).toHaveLength(5);
    expect(lines[0]).toContain('"TAF Annex 3 conformance (%)"');
    expect(lines[1]).toContain('"TTPP","Piarco"');
    expect(lines[1]).toContain('"Not met"');
    expect(lines[2]).toContain('""');
    expect(lines[3]).toContain('"Met"');
    expect(lines[4]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(lines[4]).toContain('"no"');
    expect(text.endsWith('\r\n')).toBe(true);
  });
});

describe('saveBlob', () => {
  it('clicks a download link and frees the URL', () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    saveBlob(new Blob(['a']), 'f.csv');
    expect(create).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
