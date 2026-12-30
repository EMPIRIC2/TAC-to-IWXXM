/**
 * TC-UFB-040 — the type of a pasted report, and its WMO heading line.
 * [Corpus: tests TC-UFB-040] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { RECORDED_NAMES, recordedReport } from '@/test/breakdownSamples';
import { detectReportType, withoutHeading } from './detect';

describe('AC9 type of the text', () => {
  it.each(RECORDED_NAMES)('finds the type of the recorded %s', (name) => {
    const { tac, product } = recordedReport(name);
    expect(detectReportType(tac)).toBe(product);
  });

  it.each([
    ['taf ttpp 241130z', 'TAF'],
    ['WSAZ31 LPMG 080225\nLPPO SIGMET T01 VALID', 'SIGMET'],
    ['TTZP AIRMET 1 VALID', 'AIRMET'],
    ['VOLCANIC ASH ADVISORY', 'VAA'],
    ['TROPICAL CYCLONE ADVISORY', 'TCA'],
    ['SPACE WEATHER ADVISORY', 'SWXA'],
    ['VONA', 'VONA'],
    ['TTPP 241200Z 10012KT', null],
    ['', null],
  ])('reads %j as %s', (text, expected) => {
    expect(detectReportType(text)).toBe(expected);
  });
});

describe('AC10 WMO heading line', () => {
  it.each([
    ['FTCA31 TTPP 241100\nTAF TTPP 241130Z', 'TAF TTPP 241130Z'],
    ['ftca31 ttpp 241100 AAA\ntaf ttpp', 'taf ttpp'],
    ['FTCA31 TTPP 241100\n', 'FTCA31 TTPP 241100\n'],
    ['TAF TTPP', 'TAF TTPP'],
  ])('takes the heading from %j', (text, expected) => {
    expect(withoutHeading(text)).toBe(expected);
  });
});
