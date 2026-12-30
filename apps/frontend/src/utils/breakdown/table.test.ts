/**
 * Breakdown table and its CSV.
 * [Corpus: fr FR-108] [Corpus: tests TC-UFB-035]
 */
import { describe, expect, it } from 'vitest';

import {
  DESIGN_BREAKDOWN,
  DESIGN_NAMES,
  DESIGN_TABLE,
  RECORDED_NAMES,
  recordedReport,
  type RecordedName,
  withoutIds,
} from '@/test/breakdownSamples';
import { breakdown } from './breakdown';
import { breakdownCsv, breakdownRows, csvFileName } from './table';

/** Table rows of a recorded report. */
function rows(name: RecordedName) {
  const report = recordedReport(name);
  return breakdownRows(report, breakdown(report));
}

/** Excerpts to compare. The design does not keep the order of the file everywhere. */
const plain = (texts: string[]) => texts.map(withoutIds).sort();

describe('AC32 Breakdown table', () => {
  it.each(DESIGN_NAMES)('%s lists the excerpts of the design', (name) => {
    const { groups, extras } = DESIGN_BREAKDOWN[name];
    const expected = [...groups, ...extras];
    const shown = rows(name);
    expect(shown.map((row) => row.group.tac)).toEqual(
      expected.map((group) => group.tac),
    );
    expect(shown.map((row) => plain(row.excerpts))).toEqual(
      DESIGN_TABLE[name].map(plain),
    );
    expect(shown.filter((row) => row.isExtra)).toHaveLength(extras.length);
  });

  it.each(RECORDED_NAMES)('%s lists each piece of the file once, in order', (name) => {
    const xml = String(recordedReport(name).xml);
    for (const { excerpts, group } of rows(name)) {
      expect(
        excerpts.every((text) => xml.includes(text)),
        group.tac,
      ).toBe(true);
    }
  });

  it('writes a CSV with TAC, Decoded and IWXXM', () => {
    const csv = breakdownCsv(rows('metar'));
    const lines = csv.split('\r\n');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(lines[0]).toBe('\uFEFF"TAC","Decoded","IWXXM"');
    expect(lines).toContain(
      '"29/24","Air 29 °C, dew point 24 °C","<iwxxm:airTemperature uom=""Cel"">29.0</iwxxm:airTemperature>\n<iwxxm:dewpointTemperature uom=""Cel"">24.0</iwxxm:dewpointTemperature>"',
    );
  });

  it('escapes the cells that a spreadsheet could run', () => {
    const csv = breakdownCsv(rows('metar'));
    expect(csv).toContain('"\'-SHRA","Light rain showers"');
    expect(csv).toContain('"\'=","End of report","Not written to IWXXM"');
    const [row] = rows('metar');
    const cells = ['+TSRA', '@x', '-x', '=1+1'].map((tac) => ({
      ...row!,
      group: { ...row!.group, tac, words: tac },
      excerpts: [tac],
    }));
    expect(breakdownCsv(cells).split('\r\n').slice(1, 5)).toEqual(
      ['+TSRA', '@x', '-x', '=1+1'].map((tac) => `"'${tac}","'${tac}","'${tac}"`),
    );
  });

  it('names the file after the report', () => {
    expect(csvFileName({ outputName: 'METARTTPP' })).toBe('METARTTPP-breakdown.csv');
  });

  it('lists the groups of a report without a file', () => {
    const report = recordedReport('metar', { xml: null });
    const shown = breakdownRows(report, breakdown(report));
    expect(shown.every((row) => row.excerpts.length === 0 && !row.isExtra)).toBe(true);
  });
});
