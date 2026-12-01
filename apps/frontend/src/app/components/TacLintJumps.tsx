/**
 * Direct jumps for live TAC lint issues (list under the TAC pane).
 */

import { scrubInternalDocRefs } from '@/utils/internalDocRefGuard';
import { lintJumpButtonClass } from '@/utils/lintSeverityStyle';
import { lintSeverityLabel, type JumpableLintIssue } from '@/utils/lintIssueJump';
import { ISSUE_NO_SPAN_MESSAGE } from '@/utils/issueLocate';

/**
 * Issue without a TAC character span.
 * @example
 * const _ = true;
 */
export interface UnlocatedLintIssue {
  message: string;
  severity: string;
  code?: string;
}

/**
 * Type `TacLintJumpsProps`.
 * @example
 * const _ = true;
 */
export interface TacLintJumpsProps {
  issues: JumpableLintIssue[];
  activeIndex: number | null;
  onSelect: (issue: JumpableLintIssue) => void;
  unlocatedIssues?: UnlocatedLintIssue[];
  onSelectUnlocated?: (issue: UnlocatedLintIssue) => void;
  noSpanNotice?: string | null;
}

/**
 * List rows for jumpable issues, skipping empty slots.
 *
 * @param issues - Jumpable issues
 * @param activeIndex - Selected index, or null
 * @param onSelect - Called with the chosen issue
 * @returns List items
 * @example
 * const _ = true;
 */
function lintJumpItems(
  issues: JumpableLintIssue[],
  activeIndex: number | null,
  onSelect: (issue: JumpableLintIssue) => void,
) {
  const rows = [];
  for (const [index, issue] of issues.entries()) {
    if (!issue) continue;
    rows.push(
      <li key={`${issue.start}-${issue.end}-${issue.message}`}>
        <button
          type="button"
          aria-pressed={activeIndex === index}
          className={lintJumpButtonClass(issue.severity)}
          onClick={() => onSelect(issue)}
        >
          {lintSeverityLabel(issue.severity)}: {scrubInternalDocRefs(issue.message)}
        </button>
      </li>,
    );
  }
  return rows;
}

/**
 * Issue list under the TAC pane. Severity is written out; errors also use
 * destructive text, semibold, and a light tint (not colour alone).
 *
 * @param props.issues - Jumpable lint issues
 * @param props.activeIndex - Selected index, or null
 * @param props.onSelect - Called with the chosen issue
 * @example
 * const _ = true;
 */
export function TacLintJumps({
  issues,
  activeIndex,
  onSelect,
  unlocatedIssues = [],
  onSelectUnlocated,
  noSpanNotice = null,
}: TacLintJumpsProps) {
  if (issues.length === 0 && unlocatedIssues.length === 0) return null;
  return (
    <div className="mt-2" role="group" aria-label="notes on TAC input">
      <ol className="space-y-1">
        {lintJumpItems(issues, activeIndex, onSelect)}
        {unlocatedIssues.map((issue, index) => (
          <li key={`unlocated-${issue.code ?? issue.message}-${index}`}>
            <button
              type="button"
              className={lintJumpButtonClass(issue.severity)}
              data-testid={`lint-jump-unlocated-${index}`}
              onClick={() => onSelectUnlocated?.(issue)}
            >
              {lintSeverityLabel(issue.severity)}: {scrubInternalDocRefs(issue.message)}
            </button>
          </li>
        ))}
      </ol>
      {noSpanNotice ? (
        <p
          className="mt-2 text-xs text-gray-700 dark:text-gray-200"
          data-testid="lint-issue-no-span"
          role="status"
        >
          {noSpanNotice || ISSUE_NO_SPAN_MESSAGE}
        </p>
      ) : null}
    </div>
  );
}
