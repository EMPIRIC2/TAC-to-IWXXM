/**
 * State of each report of the text after, during and between runs.
 * [Corpus: tests TC-UFB-073] [Corpus: fr FR-111]
 */
import { describe, expect, it } from 'vitest';

import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';
import { sampleReport } from '@/test/workSamples';
import { convertedOf, reportRows, rowsToDo } from './convertRows';

const A = 'METAR TTPP 241200Z 10012KT=';
const B = 'METAR TBPB 241200Z 09014KT=';
const C = 'METAR TLPL 241200Z 08010KT=';
const work = (draft: string, runIds: (string | null)[] = []) => ({
  draft,
  runIds,
  options: DEFAULT_CONVERT_OPTIONS,
  reports: [
    sampleReport('a', { tac: A }),
    sampleReport('b', { tac: B, outcome: 'failed', xml: null }),
    sampleReport('x', { tac: '', product: 'TAF' }),
  ],
});
const states = (...args: Parameters<typeof reportRows>) =>
  reportRows(...args).map((row) => row.state);

describe('AC25 rows of the result panel', () => {
  it('says which report is converted, failed, changed or not done yet', () => {
    const draft = [A, B, C].join('\n');
    expect(states(work(draft, ['a', 'b']), true, [])).toEqual([
      'converted',
      'failed',
      'idle',
    ]);
    const changed = work([`${A.slice(0, -1)} Q1013=`, B, C].join('\n'), ['a', 'b']);
    expect(states(changed, true, [])).toEqual(['changed', 'failed', 'idle']);
  });

  it('shows the report that is converted now and those that wait', () => {
    expect(states(work([A, B, C].join('\n'), ['a']), true, [1, 2])).toEqual([
      'converted',
      'working',
      'waiting',
    ]);
  });

  it('keeps a result with its report when another one moves', () => {
    const rows = reportRows(work([C, A].join('\n'), ['a', 'b']), true, []);
    expect(rows.map((row) => [row.state, row.report?.id])).toEqual([
      ['idle', undefined],
      ['converted', 'a'],
    ]);
  });

  it('asks for a new run when Keep remarks changes and the report has remarks', () => {
    const tac = `${A.slice(0, -1)} RMK HZY=`;
    const kept = {
      ...work(tac, ['r']),
      reports: [sampleReport('r', { tac, keepRemarks: true })],
    };
    expect(states(kept, true, [])).toEqual(['converted']);
    expect(states(kept, false, [])).toEqual(['changed']);
    expect(states(work(A, ['a']), false, [])).toEqual(['converted']);
  });

  it('shows an uploaded IWXXM file, and nothing for an empty text', () => {
    const rows = reportRows(work('', [null, 'x', 'gone', 'a']), true, []);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ state: 'converted', type: 'TAF', index: 1 });
    expect(states(work('  '), true, [])).toEqual([]);
  });

  it('lists what is left to convert, and each converted report once', () => {
    const rows = reportRows(work([A, B, A].join('\n'), ['a', 'b']), true, []);
    expect(rowsToDo(rows).map((row) => row.index)).toEqual([1]);
    expect(convertedOf(rows).map((report) => report.id)).toEqual(['a']);
  });
});
