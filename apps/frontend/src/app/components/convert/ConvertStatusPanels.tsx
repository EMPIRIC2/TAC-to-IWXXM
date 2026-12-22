/**
 * Convert panels for a draft, a failed report, a running convert and an
 * unreachable service.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-086]
 */
import type { WorkReport } from '@/models/workReport';
import type { OfflineFacts, RunProgress } from '@/hooks/useConvertRun';
import { stepNumber } from '@/hooks/useConvertRun';
import { CONVERT_STEPS } from '@/utils/convertFlow';
import {
  WORK_COPY,
  failedTitle,
  groupPosition,
  reportOf,
  stepOf,
  uncheckedNote,
} from '@/utils/workPagesCopy';
import { WorkIcon } from '../workpages/WorkIcons';
import { WorkStepList, type WorkStep } from '../workpages/WorkSteps';

/**
 * Placeholder before the first convert.
 * @example
 * // <ConvertDraftPanel />
 */
export function ConvertDraftPanel() {
  return (
    <div
      className="wp-panel wp-edge wp-tone-neutral text-center text-muted-foreground"
      style={{ padding: 'calc(28 * var(--px)) calc(16 * var(--px))' }}
      data-testid="convert-result-empty"
    >
      {WORK_COPY.draftEmpty}
    </div>
  );
}

/** The report text with the failing group marked. */
function StoppedText({ tac, start, end }: { tac: string; start: number; end: number }) {
  return (
    <p className="wp-raw" data-testid="convert-stopped-text">
      {tac.slice(0, start)}
      <mark className="wp-mark">{tac.slice(start, end)}</mark>
      {tac.slice(end)}
    </p>
  );
}

/**
 * Failed report: where it stopped, the rule, and how to fix it.
 * @param props.report - Failed report
 * @param props.onEdit - Put focus back in the report text
 * @param props.onOpenRule - Open the rule in Rule catalogs
 * @example
 * // <ConvertFailedPanel report={report} onEdit={() => {}} onOpenRule={() => {}} />
 */
export function ConvertFailedPanel({
  report,
  onEdit,
  onOpenRule,
}: {
  report: WorkReport;
  onEdit: () => void;
  onOpenRule: (code: string) => void;
}) {
  const stop = report.stop;
  const errors = Math.max(
    1,
    report.notes.filter((note) => note.level === 'error').length,
  );
  return (
    <section
      aria-labelledby="convert-err-h"
      className="wp-panel wp-edge wp-tone-error"
      data-testid="convert-failed"
    >
      <div className="wp-strip">
        <WorkIcon name="close" size={24} strokeWidth={2.4} />
        <div className="wp-strip__text" role="alert">
          <h2 id="convert-err-h" className="wp-strip__title">
            {failedTitle(stop ? 1 : errors)}
          </h2>
          <p className="wp-strip__sub">{WORK_COPY.failedSub}</p>
        </div>
        <button
          type="button"
          className="wp-btn wp-btn--primary"
          onClick={onEdit}
          data-testid="convert-edit-report"
        >
          {WORK_COPY.editReport}
        </button>
      </div>
      <div className="flex flex-col p-4" style={{ gap: 'calc(14 * var(--px))' }}>
        {stop ? (
          <div>
            <span className="wp-lbl" style={{ marginBottom: 'calc(6 * var(--px))' }}>
              {WORK_COPY.whereStopped}
            </span>
            <StoppedText tac={report.tac} start={stop.start} end={stop.end} />
            <p
              className="wp-small mt-[0.429rem] mb-0"
              data-testid="convert-stop-position"
            >
              {groupPosition(stop.groupIndex, stop.groupCount, stop.groupRole)}
            </p>
          </div>
        ) : null}
        <div
          className="flex flex-wrap items-start border border-error-border"
          style={{
            gap: 'calc(10 * var(--px)) calc(14 * var(--px))',
            padding: 'calc(12 * var(--px)) calc(14 * var(--px))',
          }}
        >
          <span className="wp-tag wp-tag--error">
            <span aria-hidden="true">✕ </span>
            {WORK_COPY.error}
          </span>
          <div className="min-w-0" style={{ flex: '1 1 calc(300 * var(--px))' }}>
            {stop?.code ? (
              <button
                type="button"
                className="wp-mono cursor-pointer border-0 bg-transparent p-0 font-semibold text-link underline"
                onClick={() => onOpenRule(stop.code as string)}
                data-testid="convert-stop-rule"
              >
                {stop.code}
              </button>
            ) : null}
            <p className="mt-1 mb-0 [overflow-wrap:anywhere]">
              {stop?.message ?? report.failure}
            </p>
            {stop ? (
              <p
                className="mt-1 mb-0 text-secondary-text [overflow-wrap:anywhere]"
                data-testid="convert-fix-hint"
              >
                <span className="font-semibold">{WORK_COPY.toFix}</span> {stop.fixHint}
              </p>
            ) : null}
          </div>
        </div>
        {stop && stop.uncheckedGroups > 0 ? (
          <p className="wp-small m-0">{uncheckedNote(stop.uncheckedGroups)}</p>
        ) : null}
      </div>
    </section>
  );
}

/** Steps of a running convert. */
function runningSteps(progress: RunProgress): WorkStep[] {
  const current = stepNumber(progress.step);
  const labels = {
    decode: WORK_COPY.stepDecode,
    syntax: WORK_COPY.stepSyntax,
    convert: WORK_COPY.stepConvert,
  };
  return CONVERT_STEPS.slice(0, current).map((id, index) => ({
    id,
    label: labels[id],
    state: index + 1 < current ? (id === 'decode' ? 'done' : 'passed') : 'working',
  }));
}

/**
 * Running convert: the step, a progress bar and Cancel.
 * @example
 * // <ConvertWorkingPanel progress={{ step: 'convert', index: 0, total: 1 }} onCancel={() => {}} />
 */
export function ConvertWorkingPanel({
  progress,
  onCancel,
}: {
  progress: RunProgress | null;
  onCancel: () => void;
}) {
  const shown = progress ?? { step: 'decode' as const, index: 0, total: 1 };
  const step = stepNumber(shown.step);
  const width = `${Math.max(8, Math.round(((step - 1) / CONVERT_STEPS.length) * 100))}%`;
  return (
    <section
      className="wp-panel wp-edge wp-tone-info"
      role="status"
      aria-live="polite"
      aria-labelledby="convert-working-h"
      data-testid="convert-working"
    >
      <div className="wp-strip">
        <div className="wp-strip__text">
          <h2 id="convert-working-h" className="wp-strip__title">
            {WORK_COPY.converting}
          </h2>
          <p className="wp-strip__sub">
            {shown.total > 1 ? `${reportOf(shown.index + 1, shown.total)} · ` : ''}
            {stepOf(step, CONVERT_STEPS.length)}
          </p>
        </div>
        <button
          type="button"
          className="wp-btn"
          onClick={onCancel}
          data-testid="convert-cancel"
        >
          {WORK_COPY.cancel}
        </button>
      </div>
      <div aria-hidden="true" className="wp-progress">
        <div style={{ width }} />
      </div>
      <WorkStepList
        steps={runningSteps(shown)}
        className="px-4 py-[1rem]"
        testId="convert-working-steps"
      />
    </section>
  );
}

/**
 * Unreachable service: the draft is kept; what still works; Try again.
 * @example
 * // <ConvertOfflinePanel facts={{ lastTried: '18:02', code: 'HTTP 503' }} onRetry={() => {}} statusUrl="/" />
 */
export function ConvertOfflinePanel({
  facts,
  onRetry,
  statusUrl,
}: {
  facts: OfflineFacts;
  onRetry: () => void;
  statusUrl: string;
}) {
  const lists = [
    [
      '✓ ',
      WORK_COPY.stillWorks,
      [WORK_COPY.stillWorks1, WORK_COPY.stillWorks2, WORK_COPY.stillWorks3],
    ],
    [
      '○ ',
      WORK_COPY.needsConnection,
      [
        WORK_COPY.needsConnection1,
        WORK_COPY.needsConnection2,
        WORK_COPY.needsConnection3,
      ],
    ],
  ] as const;
  return (
    <section
      aria-labelledby="convert-off-h"
      className="wp-panel wp-edge wp-tone-warning"
      data-testid="convert-offline"
    >
      <div className="wp-strip">
        <WorkIcon name="warning" size={24} strokeWidth={2.2} />
        <div className="wp-strip__text" role="alert">
          <h2 id="convert-off-h" className="wp-strip__title">
            {WORK_COPY.offlineTitle}
          </h2>
          <p className="wp-strip__sub">{WORK_COPY.offlineSub}</p>
        </div>
        <div className="wp-strip__actions">
          <a
            href={statusUrl}
            target="_blank"
            rel="noreferrer"
            className="wp-btn wp-btn--on-strip"
            data-testid="convert-service-status"
          >
            {WORK_COPY.serviceStatus}
          </a>
          <button
            type="button"
            className="wp-btn wp-btn--primary"
            onClick={onRetry}
            data-testid="convert-try-again"
          >
            {WORK_COPY.tryAgain}
          </button>
        </div>
      </div>
      <div
        className="grid gap-4 p-4"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(calc(240 * var(--px)), 1fr))',
        }}
      >
        {lists.map(([mark, title, items]) => (
          <div key={title}>
            <span className="wp-lbl" style={{ marginBottom: 'calc(6 * var(--px))' }}>
              <span aria-hidden="true">{mark}</span>
              {title}
            </span>
            <ul className="m-0 pl-[1.286rem]" style={{ lineHeight: 1.7 }}>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="wp-small m-0 px-4 pb-4" data-testid="convert-offline-facts">
        {WORK_COPY.lastTried} {facts.lastTried} UTC ·{' '}
        <span className="wp-mono">{facts.code}</span>
      </p>
    </section>
  );
}
