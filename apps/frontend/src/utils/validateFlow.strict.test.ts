/**
 * TC-VAL-STRICT-009 and 012: what the Validate step reads from the server
 * about Schematron rules it could not evaluate, and why a file was rejected.
 * [Corpus: fr FR-085 FR-087] [Corpus: api §validate] [Corpus: tests]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { installWorkApi } from '@/test/workApiFake';
import { validateReport } from './validateFlow';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validate: unevaluated rules and rejection reasons', () => {
  it('TC-VAL-STRICT-009 counts the Schematron rules the server could not evaluate', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: true,
          layers_passed: ['XML_SCHEMA', 'SCHEMATRON'],
          package_issues: [
            { code: 'SCHEMATRON_XPATH_UNSUPPORTED', message: 'a' },
            { code: 'SCHEMATRON_XPATH_UNSUPPORTED', message: 'b' },
            { code: 'OTHER', message: 'c' },
          ],
        },
      },
    });
    const result = await validateReport('<x/>', 'METAR', {});
    expect(result).toMatchObject({
      state: 'passed',
      xsd: 'passed',
      schematron: 'passed',
      unchecked: 2,
    });
  });

  it('TC-VAL-STRICT-012 shows why XSD or Schematron rejected the file', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: false,
          layers_passed: ['XML_SCHEMA'],
          layers_failed: ['SCHEMATRON'],
          issues: [],
          package_issues: [
            {
              code: 'RULE-3',
              severity: 'error',
              message: 'airTemperature shall be Cel',
            },
            { code: 'SCHEMATRON_XPATH_UNSUPPORTED', severity: 'warning', message: 'w' },
          ],
        },
      },
    });
    const result = await validateReport('<x/>', 'METAR', {});
    expect(result).toMatchObject({
      state: 'failed',
      xsd: 'passed',
      schematron: 'failed',
      messages: ['airTemperature shall be Cel'],
      unchecked: 1,
    });
  });
});
