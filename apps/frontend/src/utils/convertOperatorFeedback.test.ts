import { describe, expect, it } from 'vitest';
import {
  HEADING_SPACING_TIP,
  REMARKS_MARKER_RESIDUAL_OUTCOME,
  REMARKS_OMITTED_OUTCOME,
  REMARKS_RETAINED_OUTCOME,
  REMARKS_TOGGLE_OFF_OUTCOME,
  RESIDUALS_FOLD_REQUESTED_OUTCOME,
  convertCatchMessage,
  convertErrorCode,
  enrichConvertFailureMessage,
  resolveRemarksOutcomeFeedback,
} from './convertOperatorFeedback';

describe('convertOperatorFeedback', () => {
  it('appends a spacing tip for INVALID_AHL and heading messages', () => {
    const msg =
      'The abbreviated heading is not valid. Use TTAAii CCCC YYGGgg (optional BBB), then one or more TAC reports.';
    expect(enrichConvertFailureMessage(msg, 'INVALID_AHL')).toContain(
      HEADING_SPACING_TIP,
    );
    expect(enrichConvertFailureMessage(msg, 'INVALID_AHL')).toContain(
      'abbreviated heading',
    );
    expect(enrichConvertFailureMessage('  ', 'BULLETIN_SPLIT_FAILED')).toBe(
      HEADING_SPACING_TIP,
    );
    expect(enrichConvertFailureMessage('', 'INVALID_AHL')).toBe(HEADING_SPACING_TIP);
    expect(enrichConvertFailureMessage('other failure', 'XML_SCHEMA')).toBe(
      'other failure',
    );
  });

  it('ignores non-string convert error codes', () => {
    const err = Object.assign(new Error('x'), { code: 12 });
    expect(convertErrorCode(err)).toBeUndefined();
    expect(convertErrorCode('plain')).toBeUndefined();
  });

  it('does not duplicate the spacing tip', () => {
    const once = enrichConvertFailureMessage('Heading bad', 'INVALID_AHL');
    expect(enrichConvertFailureMessage(once, 'INVALID_AHL')).toBe(once);
  });

  it('treats missing issue lists and blank codes as no remarks outcome', () => {
    expect(resolveRemarksOutcomeFeedback({})).toBeNull();
    expect(resolveRemarksOutcomeFeedback({ issues: null })).toBeNull();
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: null }, { code: '  ' }, {}],
      }),
    ).toBeNull();
  });

  it('prefers toggle-off remarks outcome over REMARKS_EXCLUDED', () => {
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: false,
        issues: [{ code: 'REMARKS_EXCLUDED' }],
      }),
    ).toBe(REMARKS_TOGGLE_OFF_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_EXCLUDED' }],
      }),
    ).toBe(REMARKS_OMITTED_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_RETAINED' }],
      }),
    ).toBe(REMARKS_RETAINED_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [{ code: 'REMARKS_MARKER_RESIDUAL' }],
      }),
    ).toBe(REMARKS_MARKER_RESIDUAL_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        propagateResiduals: true,
        issues: [],
      }),
    ).toBe(RESIDUALS_FOLD_REQUESTED_OUTCOME);
    expect(
      resolveRemarksOutcomeFeedback({
        includeNationalRemarks: true,
        issues: [],
      }),
    ).toBeNull();
  });

  it('reads convert error codes and enriches catch messages', () => {
    const err = Object.assign(new Error('abbreviated heading is not valid'), {
      code: 'INVALID_AHL',
    });
    expect(convertErrorCode(err)).toBe('INVALID_AHL');
    expect(convertCatchMessage(err)).toContain(HEADING_SPACING_TIP);
    expect(convertCatchMessage('plain')).toMatch(/Conversion failed/i);
  });
});
