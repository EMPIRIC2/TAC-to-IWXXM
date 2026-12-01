import { describe, expect, it } from 'vitest';

import {
  conversionLogFromFailure,
  convertCatchStatus,
  failureLogFromToast,
  outcomeFromAssessment,
} from './convertOutcome';
import {
  RESULT_STATUS_ATTENTION,
  RESULT_STATUS_NOTES,
  RESULT_STATUS_VALID,
  type ResultCardAssessment,
} from './resultCard';

function card(
  partial: Partial<ResultCardAssessment> &
    Pick<ResultCardAssessment, 'status' | 'statusLabel'>,
): ResultCardAssessment {
  return {
    publishBlocked: false,
    errors: [],
    notes: [],
    ...partial,
  };
}

describe('convertOutcome', () => {
  it('S: clean assessment → Passed toast and validity strip', () => {
    const out = outcomeFromAssessment(
      card({ status: 'valid', statusLabel: RESULT_STATUS_VALID }),
      { action: 'Convert' },
    );
    expect(out.tone).toBe('passed');
    expect(out.statusLabel).toBe(RESULT_STATUS_VALID);
    expect(out.toastMessage).toBe('Convert passed');
    expect(out.showValidityStrip).toBe(true);
    expect(out.logErrors).toEqual([]);
  });

  it('S: notes assessment → notes toast with log issues', () => {
    const out = outcomeFromAssessment(
      card({
        status: 'valid-with-notes',
        statusLabel: RESULT_STATUS_NOTES,
        notes: [{ message: 'VCSH present', code: 'VCSH_PRESENT' }],
      }),
    );
    expect(out.tone).toBe('notes');
    expect(out.logIssues).toHaveLength(1);
    expect(out.showValidityStrip).toBe(true);
  });

  it('F: needs-attention toast message matches log errors', () => {
    const out = outcomeFromAssessment(
      card({
        status: 'needs-attention',
        statusLabel: RESULT_STATUS_ATTENTION,
        errors: [{ message: 'Missing terminator', code: 'ADD_TERMINATOR' }],
      }),
      { action: 'Lint' },
    );
    expect(out.tone).toBe('failed');
    expect(out.toastMessage).toBe('Missing terminator');
    expect(out.logErrors).toEqual(['Missing terminator']);
    expect(out.showValidityStrip).toBe(false);
  });

  it('V−: failureLogFromToast always seeds matching log lines', () => {
    const log = failureLogFromToast('IWXXM validation failed', 'SCHEMA');
    expect(log.errors).toEqual(['IWXXM validation failed']);
    expect(log.issues[0]).toEqual({
      message: 'IWXXM validation failed',
      code: 'SCHEMA',
    });
  });

  it('V+: empty toast message still yields a log line', () => {
    const log = failureLogFromToast('   ');
    expect(log.errors[0]).toBe('Operation failed');
    expect(log.issues).toHaveLength(1);
  });

  it('F: convertCatchStatus classifies timeout and auth', () => {
    expect(convertCatchStatus('backend timeout unreachable').type).toBe('timeout');
    expect(convertCatchStatus('401 unauthorized').message).toMatch(
      /Authentication failed/,
    );
    expect(convertCatchStatus('plain fail').message).toBe('plain fail');
  });

  it('S: conversionLogFromFailure seeds timestamped log', () => {
    const log = conversionLogFromFailure('Blocked', 'INVALID_AHL');
    expect(log.errors).toEqual(['Blocked']);
    expect(log.issues[0]).toMatchObject({
      severity: 'error',
      message: 'Blocked',
      code: 'INVALID_AHL',
    });
    expect(log.timestamp).toMatch(/T/);
  });
});
