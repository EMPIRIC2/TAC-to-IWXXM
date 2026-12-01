import { describe, expect, it } from 'vitest';
import {
  REMARKS_MARKER_RESIDUAL_OUTCOME,
  REMARKS_OMITTED_OUTCOME,
  REMARKS_RETAINED_OUTCOME,
  REMARKS_TOGGLE_OFF_OUTCOME,
  resolveRemarksOutcomeFeedback,
} from './convertOperatorFeedback';

describe('resolveRemarksOutcomeFeedback', () => {
  it('prefers toggle-off, then residual, retained, excluded', () => {
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: false,
        issues: [{ code: 'REMARKS_EXCLUDED' }],
      }),
    ).toBe(REMARKS_TOGGLE_OFF_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_MARKER_RESIDUAL' }],
      }),
    ).toBe(REMARKS_MARKER_RESIDUAL_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_RETAINED' }],
      }),
    ).toBe(REMARKS_RETAINED_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_EXCLUDED' }],
      }),
    ).toBe(REMARKS_OMITTED_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({ includeNationalRemarks: true, issues: [] }),
    ).toBeNull();
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: null }, { code: '  ' }, { code: undefined }],
      }),
    ).toBeNull();
    expect(resolveRemarksOutcomeFeedback({})).toBeNull();
  });
});
