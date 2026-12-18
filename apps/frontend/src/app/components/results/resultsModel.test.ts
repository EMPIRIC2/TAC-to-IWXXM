/**
 * Results words: notes between groups and a fully passed report.
 * [Corpus: fr FR-087] [Corpus: tests TC-UIR-228]
 */
import { describe, expect, it } from 'vitest';

import { sampleReport } from '@/test/workSamples';
import { groupOfNote, resultsStrip } from './resultsModel';

describe('results model', () => {
  it('finds no group for a note between groups', () => {
    const groups = [
      {
        id: 1,
        start: 0,
        end: 5,
        tac: 'METAR',
        words: '',
        element: null,
        fragment: null,
      },
      {
        id: 2,
        start: 10,
        end: 14,
        tac: 'TTPP',
        words: '',
        element: null,
        fragment: null,
      },
    ];
    expect(
      groupOfNote({ code: 'X', message: 'x', level: 'info', start: 6, end: 8 }, groups),
    ).toBeNull();
    expect(
      groupOfNote({ code: 'X', message: 'x', level: 'info', start: 0, end: 3 }, []),
    ).toBeNull();
  });

  it('says all five steps passed when nothing was skipped', () => {
    const strip = resultsStrip(
      sampleReport('a', {
        validation: {
          state: 'passed',
          xsd: 'passed',
          schematron: 'passed',
          messages: [],
        },
      }),
    );
    expect(strip).toEqual({
      tone: 'success',
      title: 'Passed — IWXXM ready to send',
      sub: 'All 5 validation steps passed.',
    });
  });
});
