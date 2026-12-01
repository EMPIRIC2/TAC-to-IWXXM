import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import type { ConversionIssue } from '@/utils/api';
import type { LintIssueCatalogEntry } from '@/utils/api';
import { IssueDetailDialog } from '@/app/components/IssueDetailDialog';
import { buildIssueDetail, type IssueDetailModel } from '@/utils/issueDetail';
import { ISSUE_DETAIL_OPEN } from '@/utils/issueDetailCopy';
import { scrubInternalDocRefs } from '@/utils/internalDocRefGuard';
import {
  catalogJumpTarget,
  maybeOpenCatalogForLintCode,
} from '@/utils/lintIssueCatalog';
import {
  isErrorSeverityEmphasis,
  lintSeverityErrorCardClass,
} from '@/utils/lintSeverityStyle';
import { resolveConversionLogHint } from '@/utils/conversionLogEnrichment';
import {
  issueLevelPasses,
  issueSeverityRank,
  type ConvertLogLevel,
} from '@/utils/convertParams';
import { isErrorSeverity } from '@/utils/resultCard';
import { ISSUE_NO_SPAN_MESSAGE, resolveIssueLocate } from '@/utils/issueLocate';

/**
 * Type `ConversionLog`.
 * @example
 * const _ = true;
 */
import type { ConversionLog } from '@/models/fileConverter';
export type { ConversionLog };

interface ErrorLogPanelProps {
  log: ConversionLog;
  /** Operator log level — filters conversion/validation/lint issues. */
  minLogLevel?: ConvertLogLevel;
  /** Loaded rules catalog, keyed by code. */
  catalogByCode?: Map<string, LintIssueCatalogEntry>;
  /** Open Rule catalogs on a code that is in the catalog. */
  onOpenCatalog?: (
    family?: 'conversion' | 'lint' | 'iwxxm' | 'decoding',
    code?: string,
  ) => void;
  /** Live-locate a TAC span when the issue has offsets. */
  onLocateSpan?: (span: { start: number; end: number }) => void;
}

/** Internal codes that must not appear in the operator Conversion/Validation log. */
const HIDDEN_OPERATOR_ISSUE_CODES = new Set(['DEPRECATED_PROFILE_ALIAS']);

/**
 * Code line for one conversion or validation issue.
 *
 * A code that is in the loaded catalog is a button. Any other code stays text.
 *
 * @param props.code - Issue code, when the log has one
 * @param props.className - Tone classes for the line
 * @param props.catalogByCode - Loaded catalog index
 * @param props.onOpenCatalog - Opens Rule catalogs on that code
 * @example
 * const _ = true;
 */
function LogIssueCode({
  code,
  className,
  catalogByCode,
  onOpenCatalog,
}: {
  code: string | null | undefined;
  className: string;
  catalogByCode?: Map<string, LintIssueCatalogEntry>;
  onOpenCatalog?: (
    family?: 'conversion' | 'lint' | 'iwxxm' | 'decoding',
    code?: string,
  ) => void;
}) {
  const jump = catalogJumpTarget(code, catalogByCode);
  if (!code) {
    return null;
  }
  if (!jump || !onOpenCatalog) {
    return <p className={className}>Code: {code}</p>;
  }
  return (
    <button
      type="button"
      className={`${className} cursor-pointer text-left underline decoration-dotted underline-offset-2 hover:decoration-solid`}
      data-testid={`log-issue-catalog-${jump.code}`}
      aria-label={`Open ${jump.code} in the rules catalog`}
      onClick={() =>
        maybeOpenCatalogForLintCode(onOpenCatalog, jump.catalogByCode, jump.code)
      }
    >
      Code: {jump.code}
    </button>
  );
}

/**
 * Collapsible panel showing conversion errors and filtered validation issues.
 *
 * Respects the operator minimum log level when rendering issues. Info-only
 * content uses neutral chrome (not amber/red).
 * @example
 * const _ = true;
 */
export function ErrorLogPanel({
  log,
  minLogLevel = 'INFO',
  catalogByCode,
  onOpenCatalog,
  onLocateSpan,
}: ErrorLogPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [detail, setDetail] = useState<IssueDetailModel | null>(null);
  const [noSpanNotice, setNoSpanNotice] = useState<string | null>(null);
  const visibleErrors = log.errors;
  const suppressedByCode = log.issues.filter((issue) =>
    HIDDEN_OPERATOR_ISSUE_CODES.has(String(issue.code ?? '')),
  );
  const levelHiddenIssues = log.issues.filter(
    (issue) =>
      !HIDDEN_OPERATOR_ISSUE_CODES.has(String(issue.code ?? '')) &&
      !issueLevelPasses(issue.severity, minLogLevel),
  );
  const filteredIssues = log.issues.filter(
    (issue) =>
      !HIDDEN_OPERATOR_ISSUE_CODES.has(String(issue.code ?? '')) &&
      issueLevelPasses(issue.severity, minLogLevel),
  );
  const totalCount = visibleErrors.length + filteredIssues.length;
  const levelHiddenCount = levelHiddenIssues.length;
  const hiddenCount = suppressedByCode.length + levelHiddenCount;

  const tone = useMemo(() => {
    // Danger/red when failures are present (T061); amber for warnings-only.
    if (visibleErrors.length > 0) {
      return 'danger' as const;
    }
    const hasErrorIssue = filteredIssues.some((issue) =>
      isErrorSeverity(issue.severity),
    );
    if (hasErrorIssue) {
      return 'danger' as const;
    }
    const maxRank = filteredIssues.reduce(
      (acc, issue) => Math.max(acc, issueSeverityRank(issue.severity)),
      0,
    );
    if (maxRank >= 2) {
      return 'alert' as const;
    }
    return 'neutral' as const;
  }, [visibleErrors.length, filteredIssues]);

  if (log.errors.length + log.issues.length === 0) {
    return null;
  }

  // Still hide the panel when everything was filtered (e.g. only deprecated infos).
  if (totalCount === 0 && hiddenCount === log.errors.length + log.issues.length) {
    const onlyHiddenCodes =
      log.errors.length === 0 &&
      log.issues.length > 0 &&
      log.issues.every((issue) =>
        HIDDEN_OPERATOR_ISSUE_CODES.has(String(issue.code ?? '')),
      );
    if (onlyHiddenCodes) {
      return null;
    }
  }

  const errorIssueRows = filteredIssues.flatMap((issue, index) =>
    isErrorSeverity(issue.severity) ? [{ issue, index }] : [],
  );
  const noteIssueRows = filteredIssues.flatMap((issue, index) =>
    isErrorSeverity(issue.severity) ? [] : [{ issue, index }],
  );

  const shell =
    tone === 'danger'
      ? 'mb-8 rounded-lg border-2 border-destructive/50 bg-destructive/10 dark:border-destructive/60 dark:bg-destructive/20'
      : tone === 'alert'
        ? 'mb-8 rounded-lg border-2 border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20'
        : 'mb-8 rounded-lg border border-gray-200 bg-transparent dark:border-gray-700';
  const titleClass =
    tone === 'danger'
      ? 'flex items-center gap-2 font-semibold text-destructive'
      : tone === 'alert'
        ? 'flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-100'
        : 'flex items-center gap-2 font-semibold text-gray-800 dark:text-gray-100';
  const bodyBorder =
    tone === 'danger'
      ? 'space-y-4 border-t border-destructive/30 px-4 pb-4 pt-3 dark:border-destructive/40'
      : tone === 'alert'
        ? 'space-y-4 border-t border-amber-200 px-4 pb-4 pt-3 dark:border-amber-800'
        : 'space-y-4 border-t border-gray-200 px-4 pb-4 pt-3 dark:border-gray-700';
  const headingClass =
    tone === 'danger'
      ? 'mb-2 text-sm font-semibold text-destructive'
      : tone === 'alert'
        ? 'mb-2 text-sm font-semibold text-amber-900 dark:text-amber-100'
        : 'mb-2 text-sm font-semibold text-gray-800 dark:text-gray-100';
  const textClass =
    tone === 'danger'
      ? 'text-sm text-gray-900 dark:text-gray-100'
      : tone === 'alert'
        ? 'text-sm text-amber-950 dark:text-amber-50'
        : 'text-sm text-gray-800 dark:text-gray-100';
  const issueCard =
    tone === 'danger'
      ? 'rounded border border-destructive/30 bg-white/70 p-2 dark:border-destructive/40 dark:bg-black/20'
      : tone === 'alert'
        ? 'rounded border border-amber-200 bg-white/60 p-2 dark:border-amber-800 dark:bg-black/20'
        : 'rounded border border-gray-200 bg-transparent p-2 dark:border-gray-700';
  const hintClass =
    tone === 'danger'
      ? 'mt-1 text-gray-700 dark:text-gray-300'
      : tone === 'alert'
        ? 'mt-1 text-amber-800 dark:text-amber-200'
        : 'mt-1 text-gray-600 dark:text-gray-300';
  const codeClass =
    tone === 'danger'
      ? 'mt-1 text-xs text-destructive'
      : tone === 'alert'
        ? 'mt-1 text-xs text-amber-700 dark:text-amber-300'
        : 'mt-1 text-xs text-gray-500 dark:text-gray-400';

  const renderIssueRow = (issue: ConversionIssue, index: number) => {
    const emphasizeError = isErrorSeverityEmphasis(issue.severity);
    const rowCard = emphasizeError ? lintSeverityErrorCardClass() : issueCard;
    const messageClass = emphasizeError
      ? 'font-semibold text-destructive'
      : 'font-medium';
    const catalog = issue.code ? catalogByCode?.get(issue.code) : null;
    const displayHint = resolveConversionLogHint(issue, catalog);
    return (
      <li
        key={`issue-${index}`}
        className={rowCard}
        data-error-emphasis={emphasizeError}
      >
        <button
          type="button"
          className="w-full text-left"
          data-testid={`issue-detail-open-${index}`}
          aria-label={ISSUE_DETAIL_OPEN}
          onClick={() => {
            const locate = resolveIssueLocate(issue);
            if (locate.kind === 'span') {
              setNoSpanNotice(null);
              onLocateSpan?.(locate.span);
            } else {
              setNoSpanNotice(ISSUE_NO_SPAN_MESSAGE);
            }
            setDetail(
              buildIssueDetail({
                code: issue.code,
                severity: issue.severity,
                message: issue.message,
                hint: displayHint,
                location: issue.location,
                start: issue.start,
                end: issue.end,
                catalog,
              }),
            );
          }}
        >
          <p className={messageClass}>{scrubInternalDocRefs(issue.message)}</p>
          {displayHint ? <p className={hintClass}>{displayHint}</p> : null}
        </button>
        <LogIssueCode
          code={issue.code}
          className={codeClass}
          catalogByCode={catalogByCode}
          onOpenCatalog={onOpenCatalog}
        />
      </li>
    );
  };

  return (
    <section
      className={shell}
      aria-label="Conversion error log"
      data-testid="conversion-error-log"
      data-tone={tone}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 p-4 text-left"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls="conversion-error-log-content"
      >
        <span className={titleClass}>
          <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
          Conversion / validation log ({totalCount}
          {levelHiddenCount > 0 ? ` · ${levelHiddenCount} hidden by log level` : ''})
        </span>
        {expanded ? (
          <ChevronUp className="h-5 w-5" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
      {expanded && (
        <div id="conversion-error-log-content" className={bodyBorder}>
          {noSpanNotice ? (
            <p className={textClass} data-testid="issue-no-span-notice" role="status">
              {noSpanNotice}
            </p>
          ) : null}
          {totalCount === 0 ? (
            <p className={textClass}>
              No messages at {minLogLevel} or above. Lower Log Level to see
              info/warnings.
            </p>
          ) : null}
          {(visibleErrors.length > 0 || errorIssueRows.length > 0) && (
            <section aria-label="Errors">
              <h3 className={headingClass}>Errors</h3>
              {visibleErrors.length > 0 ? (
                <ul className={`list-disc space-y-1 pl-5 ${textClass}`}>
                  {visibleErrors.map((error, index) => (
                    <li
                      key={`error-${index}`}
                      className="font-semibold text-destructive"
                    >
                      {scrubInternalDocRefs(error)}
                    </li>
                  ))}
                </ul>
              ) : null}
              {errorIssueRows.length > 0 ? (
                <ul className={`mt-2 space-y-2 ${textClass}`}>
                  {errorIssueRows.map(({ issue, index }) =>
                    renderIssueRow(issue, index),
                  )}
                </ul>
              ) : null}
            </section>
          )}
          {noteIssueRows.length > 0 ? (
            <section aria-label="Notes">
              <h3 className={headingClass}>Notes</h3>
              <ul className={`space-y-2 ${textClass}`}>
                {noteIssueRows.map(({ issue, index }) => renderIssueRow(issue, index))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
      <IssueDetailDialog detail={detail} onClose={() => setDetail(null)} />
    </section>
  );
}
