import { describe, expect, it } from 'vitest';

import {
  ISSUE_NO_SPAN_MESSAGE,
  resolveIssueLocate,
  selectionChanged,
} from './issueLocate';

describe('issueLocate', () => {
  it('S: highlight on when span present', () => {
    expect(resolveIssueLocate({ start: 4, end: 9 })).toEqual({
      kind: 'span',
      span: { start: 4, end: 9 },
    });
  });

  it('S: highlight off / missing span is honest', () => {
    expect(resolveIssueLocate({})).toEqual({
      kind: 'no-span',
      message: ISSUE_NO_SPAN_MESSAGE,
    });
    expect(resolveIssueLocate({ start: 3, end: 3 }).kind).toBe('no-span');
  });

  it('M: selectionChanged detects create/update/clear', () => {
    expect(selectionChanged(null, null)).toBe(false);
    expect(selectionChanged(null, { start: 1, end: 2 })).toBe(true);
    expect(selectionChanged({ start: 1, end: 2 }, { start: 1, end: 3 })).toBe(true);
    expect(selectionChanged({ start: 1, end: 2 }, { start: 1, end: 2 })).toBe(false);
    expect(selectionChanged({ start: 1, end: 2 }, null)).toBe(true);
  });
});
