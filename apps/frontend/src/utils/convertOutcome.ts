/**
 * Single Convert · Lint · Validate outcome for toast, strip, and log.
 *
 * [Corpus: product §F7/F10] [Corpus: ui-style]
 */

import {
  RESULT_STATUS_ATTENTION,
  RESULT_STATUS_NOTES,
  RESULT_STATUS_VALID,
  type ResultCardAssessment,
  type ResultCardLine,
} from '@/utils/resultCard';

/**
 * Operator toast / strip tone.
 * @example
 * const _ = true;
 */
export type ConvertOutcomeTone = 'passed' | 'notes' | 'failed';

/**
 * Unified operator outcome derived from a result-card assessment.
 * @example
 * const _ = true;
 */
export interface ConvertOutcome {
  tone: ConvertOutcomeTone;
  statusLabel: string;
  toastMessage: string;
  logErrors: string[];
  logIssues: ResultCardLine[];
  showValidityStrip: boolean;
}

/**
 * Ensure a failure toast always has a matching log payload.
 *
 * @param message - Operator-facing failure text
 * @param code - Optional issue code
 * @returns Log errors + one issue line
 * @example
 * const _ = true;
 */
export function failureLogFromToast(
  message: string,
  code?: string | null,
): { errors: string[]; issues: ResultCardLine[] } {
  const trimmed = message.trim() || 'Operation failed';
  const issue: ResultCardLine = code?.trim()
    ? { message: trimmed, code: code.trim() }
    : { message: trimmed };
  return { errors: [trimmed], issues: [issue] };
}

/**
 * Conversion-log payload matching a failure toast.
 *
 * @param message - Operator failure text
 * @param code - Optional issue code
 * @returns Log object for updateConversionLog
 * @example
 * const _ = true;
 */
export function conversionLogFromFailure(
  message: string,
  code?: string | null,
): {
  timestamp: string;
  errors: string[];
  issues: Array<{ severity: string; message: string; code?: string }>;
} {
  const seeded = failureLogFromToast(message, code);
  return {
    timestamp: new Date().toISOString(),
    errors: seeded.errors,
    issues: seeded.issues.map((line) => ({
      severity: 'error',
      message: line.message,
      ...(line.code ? { code: line.code } : {}),
    })),
  };
}

/**
 * Failed Convert · Lint · Validate outcome.
 *
 * @param assessment - Result card assessment
 * @param action - Operator action verb
 * @returns Failed outcome
 * @example
 * const _ = true;
 */
function failedOutcome(
  assessment: ResultCardAssessment,
  action: string,
): ConvertOutcome {
  const first =
    assessment.errors[0]?.message ??
    assessment.notes[0]?.message ??
    `${action} needs attention`;
  const logErrors =
    assessment.errors.length > 0 ? assessment.errors.map((e) => e.message) : [first];
  return {
    tone: 'failed',
    statusLabel: assessment.statusLabel || RESULT_STATUS_ATTENTION,
    toastMessage: first,
    logErrors,
    logIssues: [...assessment.errors, ...assessment.notes],
    showValidityStrip: false,
  };
}

/**
 * Build one outcome so toast, strip, ResultStatus, and log stay aligned.
 *
 * @param assessment - Result card assessment
 * @param opts.action - Short verb for toast (Convert / Validate / Lint)
 * @returns Unified outcome
 * @example
 * const _ = true;
 */
export function outcomeFromAssessment(
  assessment: ResultCardAssessment,
  opts?: { action?: string },
): ConvertOutcome {
  const action = (opts?.action ?? 'Convert').trim() || 'Convert';
  if (assessment.status === 'needs-attention') {
    return failedOutcome(assessment, action);
  }
  if (assessment.status === 'valid-with-notes') {
    return {
      tone: 'notes',
      statusLabel: assessment.statusLabel || RESULT_STATUS_NOTES,
      toastMessage: `${action} passed with notes`,
      logErrors: [],
      logIssues: assessment.notes,
      showValidityStrip: true,
    };
  }
  return {
    tone: 'passed',
    statusLabel: RESULT_STATUS_VALID,
    toastMessage: `${action} passed`,
    logErrors: [],
    logIssues: [],
    showValidityStrip: true,
  };
}

/**
 * Classify a convert catch error for toast + status banner.
 *
 * @param errorMessage - Enriched operator message
 * @returns Status type and toast text
 * @example
 * const _ = true;
 */
export function convertCatchStatus(errorMessage: string): {
  type: 'timeout' | 'error';
  message: string;
} {
  const lower = errorMessage.toLowerCase();
  if (lower.includes('timeout') || lower.includes('unreachable')) {
    return {
      type: 'timeout',
      message:
        'Conversion timeout - Backend may be unreachable. Please check if the API server is running.',
    };
  }
  if (lower.includes('401') || lower.includes('unauthorized')) {
    return {
      type: 'error',
      message: 'Authentication failed. Please ensure you are logged in.',
    };
  }
  return { type: 'error', message: errorMessage };
}
