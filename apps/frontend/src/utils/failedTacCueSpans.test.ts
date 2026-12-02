/**
 * Hard-convert Failed-TAC cue mapping (UX-02 / quarantine).
 */

import { describe, expect, it } from 'vitest';
import { isFailedTacCueIssueCode, resolveFailedTacCueSpans } from './failedTacCueSpans';

describe('isFailedTacCueIssueCode', () => {
  it('matches TRANSLATION_FAILED and incomplete TAF issue time', () => {
    expect(isFailedTacCueIssueCode('TRANSLATION_FAILED')).toBe(true);
    expect(isFailedTacCueIssueCode('incomplete_issue_time')).toBe(true);
    expect(isFailedTacCueIssueCode('UNKNOWN_ICAO')).toBe(false);
    expect(isFailedTacCueIssueCode(null)).toBe(false);
  });
});

describe('resolveFailedTacCueSpans', () => {
  it('returns API failed_spans on soft-preview soft-fail', () => {
    const spans = resolveFailedTacCueSpans({
      softPreview: true,
      ok: false,
      failedSpans: [
        { start: 9, end: 15, code: 'INCOMPLETE_ISSUE_TIME', message: '15055Z' },
      ],
      issues: [],
    });
    expect(spans).toEqual([
      {
        start: 9,
        end: 15,
        code: 'INCOMPLETE_ISSUE_TIME',
        message: '15055Z',
      },
    ]);
  });

  it('hides cue on soft-preview pass even when issues list a cue code', () => {
    expect(
      resolveFailedTacCueSpans({
        softPreview: true,
        ok: true,
        failedSpans: [],
        issues: [{ code: 'TRANSLATION_FAILED', message: 'quarantine' }],
        tacLength: 40,
      }),
    ).toEqual([]);
  });

  it('maps TRANSLATION_FAILED issues onto a full-buffer cue on hard convert', () => {
    const tac = 'TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020=';
    const spans = resolveFailedTacCueSpans({
      softPreview: false,
      ok: true,
      failedSpans: [],
      issues: [
        {
          code: 'TRANSLATION_FAILED',
          message: 'Convert could not build an operational IWXXM report from this TAC.',
        },
      ],
      tacLength: tac.length,
    });
    expect(spans).toEqual([
      {
        start: 0,
        end: tac.length,
        code: 'TRANSLATION_FAILED',
        message: 'Convert could not build an operational IWXXM report from this TAC.',
      },
    ]);
  });

  it('keeps issue locators for incomplete TAF on hard convert', () => {
    const spans = resolveFailedTacCueSpans({
      softPreview: false,
      ok: true,
      failedSpans: [],
      issues: [
        {
          start: 9,
          end: 15,
          code: 'INCOMPLETE_ISSUE_TIME',
          message: "This TAF issue time '15055Z' is incomplete.",
        },
      ],
      tacLength: 50,
    });
    expect(spans[0]).toMatchObject({
      start: 9,
      end: 15,
      code: 'INCOMPLETE_ISSUE_TIME',
    });
  });

  it('prefers hard-convert API failed_spans when present', () => {
    const spans = resolveFailedTacCueSpans({
      softPreview: false,
      ok: true,
      failedSpans: [{ start: 0, end: 4, code: 'TRANSLATION_FAILED' }],
      issues: [{ code: 'TRANSLATION_FAILED', message: 'ignored when spans exist' }],
      tacLength: 40,
    });
    expect(spans).toEqual([{ start: 0, end: 4, code: 'TRANSLATION_FAILED' }]);
  });

  it('drops invalid API spans and returns empty when no cue issues', () => {
    expect(
      resolveFailedTacCueSpans({
        softPreview: false,
        ok: true,
        failedSpans: [{ start: 5, end: 5, code: 'X' }],
        issues: [{ code: 'UNKNOWN_ICAO', message: 'note only' }],
        tacLength: 10,
      }),
    ).toEqual([]);
  });

  it('skips API spans whose start/end are not numbers', () => {
    expect(
      resolveFailedTacCueSpans({
        softPreview: false,
        ok: true,
        failedSpans: [
          { start: '0' as unknown as number, end: 4, code: 'TRANSLATION_FAILED' },
          { start: 0, end: '4' as unknown as number, code: 'TRANSLATION_FAILED' },
        ],
        issues: [],
        tacLength: 10,
      }),
    ).toEqual([]);
  });

  it('maps cue issues with nullish issues/tacLength and no message', () => {
    expect(
      resolveFailedTacCueSpans({
        softPreview: false,
        ok: true,
        failedSpans: [],
        issues: null,
      }),
    ).toEqual([]);

    expect(
      resolveFailedTacCueSpans({
        softPreview: false,
        ok: true,
        failedSpans: [],
        issues: [{ code: 'TRANSLATION_FAILED' }],
      }),
    ).toEqual([{ start: 0, end: 1, code: 'TRANSLATION_FAILED' }]);
  });

  it('normalizes soft-fail spans without code and null failedSpans', () => {
    expect(
      resolveFailedTacCueSpans({
        softPreview: true,
        ok: false,
        failedSpans: undefined,
        issues: [],
      }),
    ).toEqual([]);

    expect(
      resolveFailedTacCueSpans({
        softPreview: true,
        ok: false,
        failedSpans: [{ start: 1, end: 4 }],
        issues: [],
      }),
    ).toEqual([{ start: 1, end: 4 }]);
  });
});
