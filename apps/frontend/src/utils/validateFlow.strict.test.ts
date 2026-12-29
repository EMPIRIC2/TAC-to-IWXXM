/**
 * TC-VAL-STRICT-009 and 012: what the Validate step reads from the server
 * about Schematron rules it could not evaluate, and why a file was rejected.
 * [Corpus: fr FR-085 FR-087] [Corpus: api §validate] [Corpus: tests]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WORK_FIXTURES, installWorkApi } from '@/test/workApiFake';
import { validateReport } from './validateFlow';

afterEach(() => {
  vi.unstubAllGlobals();
});

const issue = (code: string, severity: string, message: string) => ({
  code,
  severity,
  message,
  hint: null,
  step: 'schematron',
  start: null,
  end: null,
});

describe('validate: unevaluated rules and rejection reasons', () => {
  it('TC-VAL-STRICT-009 counts the Schematron rules the server could not evaluate', async () => {
    installWorkApi({
      validate: {
        body: {
          ...WORK_FIXTURES.validateGood,
          issues: [
            issue('SCHEMATRON_XPATH_UNSUPPORTED', 'warning', 'a'),
            issue('SCHEMATRON_XPATH_UNSUPPORTED', 'warning', 'b'),
            issue('SCHEMATRON', 'warning', 'c'),
          ],
        },
      },
    });
    const result = await validateReport('<x/>', {});
    expect(result).toMatchObject({
      state: 'passed',
      xsd: 'passed',
      schematron: 'passed',
      messages: [],
      unchecked: 2,
    });
  });

  it('TC-VAL-STRICT-012 shows why Schematron rejected the file', async () => {
    installWorkApi({
      validate: {
        body: {
          ...WORK_FIXTURES.validateGood,
          ok: false,
          steps: { ...WORK_FIXTURES.validateGood.steps, schematron: 'failed' },
          issues: [
            issue('SCHEMATRON', 'error', 'airTemperature shall be Cel'),
            issue('SCHEMATRON_XPATH_UNSUPPORTED', 'warning', 'w'),
          ],
        },
      },
    });
    const result = await validateReport('<x/>', {});
    expect(result).toMatchObject({
      state: 'failed',
      xsd: 'passed',
      schematron: 'failed',
      messages: ['airTemperature shall be Cel'],
      unchecked: 1,
    });
  });
});
