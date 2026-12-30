/**
 * Several reports in one text: where each one is, and what add, remove and
 * change do to the text.
 * [Corpus: tests TC-UFB-070] [Corpus: fr FR-111]
 */
import { describe, expect, it } from 'vitest';

import {
  addReport,
  listReports,
  oneLine,
  removeReport,
  replaceReport,
  typeOf,
} from './reportList';

const A = 'METAR TTPP 241200Z 10012KT 9999 FEW018 29/24 Q1013=';
const B = 'METAR TBPB 241200Z 09014KT 9999 SCT020 28/23 Q1014=';
const C = 'SPECI TLPL 241217Z 08010KT 9999 FEW020 29/23 Q1014=';
const SIGMET =
  'TTZP SIGMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR EMBD TS OBS NC=';

const texts = (draft: string, type = 'METAR') =>
  listReports(draft, type).map((report) => report.text);

describe('AC21 reports in one text', () => {
  it('finds one report for each equals sign and says its type', () => {
    const draft = [A, B, C].join('\n');
    const reports = listReports(draft, 'auto');
    expect(reports.map((report) => report.text)).toEqual([A, B, C]);
    expect(reports.map((report) => report.type)).toEqual(['METAR', 'METAR', 'SPECI']);
    for (const report of reports) {
      expect(draft.slice(report.start, report.end)).toBe(report.text);
    }
  });

  it('finds a report that starts on a new line without an equals sign before it', () => {
    const open = A.replace('=', '');
    expect(texts(`${open}\n${B}`)).toEqual([open, B]);
    expect(texts(`${open}\nTBPB 241200Z 09014KT=`)).toEqual([
      open,
      'TBPB 241200Z 09014KT=',
    ]);
  });

  it('keeps a wrapped report and a keyword on its own line as one report', () => {
    const wrapped = 'METAR TTPP 241200Z 10012KT\n  9999 FEW018 29/24 Q1013=';
    expect(texts(`${wrapped}\n${B}`)).toEqual([wrapped, B]);
    const bulletin = 'METAR\nTTPP 241200Z 10012KT=\nTBPB 241200Z 09014KT=';
    expect(texts(bulletin)).toEqual([
      'METAR\nTTPP 241200Z 10012KT=',
      'TBPB 241200Z 09014KT=',
    ]);
    expect(listReports('TAF\nTTPP 241130Z=\nTBPB 241130Z=', 'METAR')[1]?.type).toBe(
      'TAF',
    );
  });

  it('leaves the WMO heading of a later bulletin out of the report', () => {
    expect(texts(`${A}\nSABB31 TBPB 241200\n${B}`)).toEqual([A, B]);
  });

  it('keeps a report of another type whole, and an empty text as one report', () => {
    expect(texts(SIGMET, 'SIGMET')).toEqual([SIGMET]);
    expect(texts(`${SIGMET}\n${SIGMET}`)).toHaveLength(1);
    expect(listReports('', 'TAF')).toEqual([
      { text: '', start: 0, end: 0, type: 'TAF' },
    ]);
    expect(texts(`${A} \n`)).toEqual([`${A} \n`]);
  });

  it('keeps the space at the end of the last report while it is typed', () => {
    expect(texts(`${A}\nMETAR TBPB `)).toEqual([A, 'METAR TBPB ']);
  });
});

describe('type of a text', () => {
  it('reads the text first, then a keyword in it, then the chosen type', () => {
    expect(typeOf('TAF TTPP', 'METAR')).toBe('TAF');
    expect(typeOf('SIGMET NOVEMBER 2 VALID UNTIL 241600', 'METAR')).toBe('SIGMET');
    expect(typeOf('', 'VAA')).toBe('VAA');
    expect(typeOf('', 'auto')).toBe('METAR');
    expect(typeOf('', 'IWXXM')).toBe('METAR');
  });
});

describe('AC21 change, add and remove one report', () => {
  const draft = [A, B, C].join('\n');

  it('changes only the report that is edited', () => {
    const next = B.replace('09014KT', '18015KT');
    expect(replaceReport(draft, 'METAR', 1, next)).toBe([A, next, C].join('\n'));
  });

  it('closes the reports with an equals sign when they would run together', () => {
    const open = 'TTPP 241200Z 10012KT';
    const joined = replaceReport(
      `${open}\nTBPB 241200Z 09014KT=`,
      'METAR',
      1,
      'TBPB 24',
    );
    expect(joined).toBe(`${open}=\nTBPB 24`);
    expect(texts(joined)).toHaveLength(2);
  });

  it('adds a report with the type and the times of the one in use', () => {
    expect(addReport(A, 'METAR', 0)).toBe(`${A}\nMETAR 241200Z=`);
    expect(addReport(draft, 'METAR', 2)).toBe(`${draft}\nSPECI 241217Z=`);
    expect(addReport('TAF TTPP 241130Z 2412/2512 09012KT', 'TAF', 0)).toBe(
      'TAF TTPP 241130Z 2412/2512 09012KT=\nTAF 241130Z 2412/2512=',
    );
  });

  it('adds a second report to an empty one', () => {
    const two = addReport('', 'METAR', 0);
    expect(two).toBe('METAR=\nMETAR=');
    expect(texts(two)).toHaveLength(2);
  });

  it('removes one report and keeps the others as they are', () => {
    expect(removeReport(draft, 'METAR', 0)).toBe([B, C].join('\n'));
    expect(removeReport(draft, 'METAR', 1)).toBe([A, C].join('\n'));
    expect(removeReport(draft, 'METAR', 2)).toBe([A, B].join('\n'));
    expect(removeReport(A, 'METAR', 0)).toBe('');
  });
});

describe('text to send', () => {
  it('writes a wrapped line report on one line of the same length', () => {
    const wrapped = 'METAR TTPP 241200Z\n10012KT=';
    expect(oneLine(wrapped, 'METAR')).toBe('METAR TTPP 241200Z 10012KT=');
    expect(oneLine(SIGMET, 'SIGMET')).toBe(SIGMET);
  });
});

describe('reports wrapped over lines', () => {
  const BELIZE = [
    'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023',
    'PROB30 TEMPO 3018/3021 TS FEW012CB',
    'PROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
  ].join('\n');
  const KINGSTON = [
    'TAF MKJP 081700Z 0818/0918 09012KT 9999 SCT018',
    'BECMG 0902/0904 14008KT=',
  ].join('\n');

  it('a TAF with its changes on new lines is one report', () => {
    expect(listReports(BELIZE, 'TAF')).toEqual([
      { text: BELIZE, start: 0, end: BELIZE.length, type: 'TAF' },
    ]);
  });

  it('a second TAF starts at its own station', () => {
    const both = `${BELIZE}\n\n${KINGSTON}`;
    expect(listReports(both, 'TAF').map((one) => one.text)).toEqual([BELIZE, KINGSTON]);
  });
});
