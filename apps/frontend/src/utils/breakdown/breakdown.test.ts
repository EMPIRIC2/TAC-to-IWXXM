/**
 * Breakdown of a report: each TAC group in parts, each part with the exact
 * piece of the IWXXM file that holds it.
 * [Corpus: fr FR-108] [Corpus: tests TC-UFB-030 TC-UFB-031 TC-UFB-032]
 */
import { describe, expect, it } from 'vitest';

import {
  DESIGN_BREAKDOWN,
  DESIGN_NAMES,
  EXAMPLE_NAMES,
  RECORDED_NAMES,
  excerptOf,
  recordedReport,
  rowsOf,
  withoutIds,
  recordedRows as rows,
} from '@/test/breakdownSamples';
import { breakdown } from './breakdown';

describe('AC30 breakdown against the design', () => {
  it.each(DESIGN_NAMES)(
    '%s shows the groups, words and parts of the design',
    (name) => {
      const report = recordedReport(name);
      const result = breakdown(report);
      const shown = result.groups.map((group) => ({
        tac: group.tac,
        words: group.words,
        level: group.level,
        note: group.note,
        parts: group.parts.map((part) => [
          part.tac,
          part.meaning,
          part.same ? 'in the same code' : withoutIds(excerptOf(report, part) ?? ''),
        ]),
      }));
      expect(shown).toEqual(DESIGN_BREAKDOWN[name].groups);
    },
  );

  it.each(DESIGN_NAMES)('AC31 %s lists the parts that are not in the TAC', (name) => {
    const report = recordedReport(name);
    const { extras } = breakdown(report);
    expect(extras.map((extra) => [extra.tac, extra.words, extra.note])).toEqual(
      DESIGN_BREAKDOWN[name].extras.map((extra) => [
        extra.tac,
        extra.words,
        extra.note,
      ]),
    );
    extras.forEach((extra, index) => {
      expect(
        extra.parts.map((part) => [
          part.tac,
          part.meaning,
          withoutIds(excerptOf(report, part) ?? ''),
        ]),
      ).toEqual(
        DESIGN_BREAKDOWN[name].extras[index]!.parts.map(([tac, meaning, xml]) => [
          tac,
          meaning,
          withoutIds(String(xml)),
        ]),
      );
    });
  });
});

describe('AC30 excerpts', () => {
  it.each(RECORDED_NAMES)('%s: every excerpt is a piece of the file', (name) => {
    const report = recordedReport(name);
    const { groups, extras } = breakdown(report);
    expect(groups.length).toBeGreaterThan(0);
    for (const part of [...groups, ...extras].flatMap((group) => group.parts)) {
      expect(part.tac + part.meaning).not.toBe('');
      if (part.xmlStart !== null) {
        expect(part.xmlStart).toBeGreaterThanOrEqual(0);
        expect(part.xmlEnd).toBeGreaterThan(part.xmlStart);
        expect(part.xmlEnd).toBeLessThanOrEqual(String(report.xml).length);
      }
    }
  });

  it.each(RECORDED_NAMES)('%s: no TAC text is left out of the groups', (name) => {
    const report = recordedReport(name);
    const ink = (text: string) => text.replace(/\s/g, '');
    const shown = ink(
      breakdown(report)
        .groups.map((group) => group.tac)
        .join(''),
    );
    const title = /^(VA ADVISORY|TC ADVISORY|SWX ADVISORY|VONA)\s/;
    expect(shown).toBe(
      ink(report.tac.replace(title, '')).replace(/=$/, shown.endsWith('=') ? '=' : ''),
    );
  });

  it.each(EXAMPLE_NAMES)('%s: every group of the example has plain words', (name) => {
    for (const group of breakdown(recordedReport(name)).groups) {
      expect(group.words).not.toBe('');
      expect(group.words).not.toBe(group.tac);
    }
  });

  it('T32 splits 29/24 into air temperature and dew point', () => {
    expect(rows('metar', '29/24')).toEqual([
      '29 | Air 29 °C | <iwxxm:airTemperature uom="Cel">29.0</iwxxm:airTemperature>',
      '24 | Dew point 24 °C | <iwxxm:dewpointTemperature uom="Cel">24.0</iwxxm:dewpointTemperature>',
    ]);
  });

  it('says a value is not written when the file has another value', () => {
    const report = recordedReport('metar');
    report.xml = String(report.xml).replace('>29.0<', '>19.0<');
    expect(rowsOf(report, breakdown(report), '29/24')[0]).toBe(
      '29 | Air 29 °C | not written',
    );
  });

  it('shows the groups of a report with no file, with nothing written', () => {
    const report = recordedReport('metar', { xml: null });
    const { groups, extras } = breakdown(report);
    expect(groups).toHaveLength(12);
    expect(
      groups.flatMap((group) => group.parts).every((part) => part.xmlStart === null),
    ).toBe(true);
    expect(extras).toEqual([]);
  });
});

describe('AC31 report status', () => {
  /** Status group of a file with these attributes. */
  const status = (product: string, attributes: string) =>
    breakdown(
      recordedReport('metar', {
        product,
        xml: `<iwxxm:REPORT ${attributes}></iwxxm:REPORT>`,
      }),
    ).extras[1]!;

  it.each([
    [
      'METAR',
      'reportStatus="CORRECTION" permissibleUsage="NON-OPERATIONAL"',
      'Correction, a test or an exercise',
    ],
    [
      'TAF',
      'reportStatus="AMENDMENT" permissibleUsage="OPERATIONAL"',
      'Amendment, for real use',
    ],
    [
      'AIRMET',
      'reportStatus="OTHER" permissibleUsage="OPERATIONAL"',
      'OTHER, for real use',
    ],
  ])('%s %s', (product, attributes, words) => {
    expect(status(product, attributes).words).toBe(words);
  });

  it('says when the station is automatic', () => {
    const { extras } = breakdown(recordedReport('metar_full'));
    expect(extras[1]!.parts.map((part) => part.meaning)).toEqual([
      'Corrects an earlier report',
      'For real use, not an exercise',
      'Marked AUTO',
    ]);
  });

  it('drops "not" from the CAVOK words when the report has CAVOK', () => {
    const { extras } = breakdown(recordedReport('metar_cavok'));
    expect(extras[2]!.parts[1]!.meaning).toBe('Airport observation, CAVOK');
  });

  it('reads a report type it does not know without rules for its tags', () => {
    expect(
      breakdown(recordedReport('metar', { product: 'OTHER' })).extras[2]!.parts,
    ).toEqual([]);
  });
});
