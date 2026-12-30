/**
 * Look of the group cells and the place of the panel on a narrow page.
 * [Corpus: ui-style §Breakdown] [Corpus: tests TC-UFB-034]
 */
import { describe, expect, it } from 'vitest';

import { recordedReport, type RecordedName } from '@/test/breakdownSamples';
import { breakdown } from './breakdown';
import { cellsOf, panelOrder } from './cells';

/** Cells of a recorded report. */
const cells = (name: RecordedName) => cellsOf(breakdown(recordedReport(name)));

describe('Breakdown cells', () => {
  it('starts a line at each change group of a TAF', () => {
    const first = cells('taf').filter((cell) => cell.isFirst);
    expect(first.map((cell) => cell.group.tac)).toEqual(['TEMPO', 'BECMG']);
  });

  it('gives a long SIGMET group two columns and small text', () => {
    const wide = cells('sigmet').filter((cell) => cell.isWide);
    expect(wide.map((cell) => [cell.group.tac.slice(0, 14), cell.size])).toEqual([
      ['WI N1200 W0600', 'small'],
    ]);
  });

  it.each([
    ['metar', 'TTPP', 'large'],
    ['sigmet', 'VALID 241200/241600', 'medium'],
    ['vaa', 'DTG: 20240923/0130Z', 'small'],
  ] as const)('%s %s has %s text', (name, tac, size) => {
    expect(cells(name).find((cell) => cell.group.tac === tac)?.size).toBe(size);
  });

  it('puts the panel after the line of the chosen group', () => {
    const order = (name: RecordedName, pick: number) => {
      const result = breakdown(recordedReport(name));
      return panelOrder(cellsOf(result), result.layout, pick);
    };
    // Two short groups on a line: 0 and 1, 2 and 3.
    expect([0, 1, 2, 3].map((pick) => order('metar', pick))).toEqual([3, 3, 7, 7]);
    // Advisory lines take the whole width.
    expect([0, 1, 2].map((pick) => order('vaa', pick))).toEqual([1, 3, 5]);
    // A group that starts a line leaves the line before it short.
    const taf = cells('taf');
    const tempo = taf.findIndex((cell) => cell.group.tac === 'TEMPO');
    expect(order('taf', tempo)).toBe((tempo + 1) * 2 + 1);
    // The wide SIGMET group is alone on its line.
    const area = cells('sigmet').findIndex((cell) => cell.isWide);
    expect(order('sigmet', area)).toBe(area * 2 + 1);
    // Parts that are not in the TAC open the panel at the end.
    expect(order('metar', 99)).toBe(9999);
  });
});
