import { describe, expect, it } from 'vitest';

import {
  buildTacXmlBundleEntries,
  tacTtToIwxxmTt,
  wmoBundleZipName,
  wmoIwxxmFileName,
} from './wmoBundle';

describe('wmoBundle', () => {
  it('S: paired TAC+XML (+meta) bundle shape', () => {
    const entries = buildTacXmlBundleEntries({
      xmlName: 'report.xml',
      xmlContent: '<iwxxm/>',
      tacName: 'report.tac',
      tacContent: 'METAR TTPP =',
      metaName: 'report.meta.json',
      metaContent: '{"ok":true}',
    });
    expect(entries.map((e) => e.name)).toEqual([
      'report.xml',
      'report.tac',
      'report.meta.json',
    ]);
    expect(entries[1]?.content).toContain('METAR');
  });

  it('S: WMO filename from AHL parts', () => {
    expect(
      wmoIwxxmFileName(
        {
          tt: 'SA',
          aa: 'US',
          ii: '31',
          cccc: 'TTPP',
          yygggg: '081200',
          stamp: '20260408120000',
        },
        'fallback.xml',
      ),
    ).toBe('A_LAUS31TTPP081200_C_TTPP_20260408120000.xml');
  });

  it('F: incomplete AHL falls back to xml name', () => {
    expect(wmoIwxxmFileName({ tt: 'SA' }, 'manual_input.xml')).toBe('manual_input.xml');
    expect(wmoIwxxmFileName({ tt: 'SA' }, 'manual_input')).toBe('manual_input.xml');
    expect(wmoIwxxmFileName({}, '')).toBe('download.xml');
  });

  it('S: ready AHL without stamp pads yygggg; missing tt uses fallback', () => {
    expect(
      wmoIwxxmFileName(
        {
          tt: 'SA',
          aa: 'US',
          ii: '31',
          cccc: 'TTPP',
          yygggg: '081200',
        },
        'fallback.xml',
      ),
    ).toBe('A_LAUS31TTPP081200_C_TTPP_08120000000000.xml');
    expect(
      wmoIwxxmFileName(
        { aa: 'US', ii: '31', cccc: 'TTPP', yygggg: '081200' },
        'no-tt.xml',
      ),
    ).toBe('no-tt.xml');
  });

  it('V+: TAC T1T2 maps to IWXXM T1T2', () => {
    expect(tacTtToIwxxmTt('SA')).toBe('LA');
    expect(tacTtToIwxxmTt('ws')).toBe('LS');
    expect(tacTtToIwxxmTt('ZZ')).toBeNull();
  });

  it('M: zip name create/update stems', () => {
    expect(wmoBundleZipName(null)).toBe('wmo-iwxxm-bundle.zip');
    expect(wmoBundleZipName('TTPP')).toBe('TTPP-wmo-bundle.zip');
  });
});
