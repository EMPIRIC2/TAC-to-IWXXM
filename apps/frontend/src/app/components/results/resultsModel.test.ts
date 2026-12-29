/**
 * Results words: a fully passed report.
 * [Corpus: fr FR-087] [Corpus: tests TC-UIR-228]
 */
import { describe, expect, it } from 'vitest';

import { sampleReport } from '@/test/workSamples';
import { resultsStrip } from './resultsModel';

describe('results model', () => {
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
