/**
 * Live issue locate: scroll/select span or honest missing-span message.
 *
 * [Corpus: product §F10] [Corpus: ui-style]
 */

/** Shown when an issue has no character span to highlight. */
export const ISSUE_NO_SPAN_MESSAGE =
  'This issue has no highlighted span in the TAC text. Open the issue detail for the message.';

/**
 * Span offsets that can be selected in the TAC editor.
 * @example
 * const _ = true;
 */
export interface IssueLocateSpan {
  start: number;
  end: number;
}

/**
 * Result of resolving how to present an issue selection.
 * @example
 * const _ = true;
 */
export type IssueLocateResult =
  | { kind: 'span'; span: IssueLocateSpan }
  | { kind: 'no-span'; message: string };

/**
 * Resolve locate behavior for one issue.
 *
 * @param issue - Optional start/end character offsets
 * @returns Span to select, or a plain no-span message
 * @example
 * const _ = true;
 */
export function resolveIssueLocate(issue: {
  start?: number | null;
  end?: number | null;
}): IssueLocateResult {
  const start = issue.start;
  const end = issue.end;
  if (
    typeof start === 'number' &&
    typeof end === 'number' &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    end > start
  ) {
    return { kind: 'span', span: { start, end } };
  }
  return { kind: 'no-span', message: ISSUE_NO_SPAN_MESSAGE };
}

/**
 * Incremental selection mark for live highlight (avoids full re-paint of marks).
 *
 * @param previous - Prior selected span, if any
 * @param next - Newly selected span, if any
 * @returns Whether the selection actually changed
 * @example
 * const _ = true;
 */
export function selectionChanged(
  previous: IssueLocateSpan | null,
  next: IssueLocateSpan | null,
): boolean {
  if (previous == null && next == null) return false;
  if (previous == null || next == null) return true;
  return previous.start !== next.start || previous.end !== next.end;
}
