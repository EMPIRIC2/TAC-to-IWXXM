/**
 * Results page: one report at a time — the status, the five validation
 * steps, notes with a link to their rule, the way to Breakdown, and the
 * IWXXM and raw TAC files.
 * [Corpus: ui-style §Results] [Corpus: fr FR-087] [Corpus: journeys UJ-UIR-202]
 */
import { useMemo, useState } from 'react';

import { useConvertRun } from '@/hooks/useConvertRun';
import { useWorkStore } from '@/hooks/useWorkStore';
import type { WorkNote, WorkReport } from '@/models/workReport';
import type { AppView } from '@/utils/appRoutes';
import { breakdown } from '@/utils/breakdown/breakdown';
import { BREAKDOWN_COPY } from '@/utils/breakdownCopy';
import { historyBackend } from '@/utils/historyBackend';
import { downloadReportXml } from '@/utils/workDownloads';
import {
  WORK_COPY,
  notesAnswer,
  stepsTag,
  validationAnswer,
} from '@/utils/workPagesCopy';
import { activeReport, setWorkState, type WorkState } from '@/utils/workStore';
import { ShellLink } from '../ShellLink';
import { WorkAccordion } from '../workpages/WorkAccordion';
import { WorkIcon } from '../workpages/WorkIcons';
import { ReportSteps } from '../workpages/WorkSteps';
import { resultStage } from '../convert/convertResultModel';
import { ResultsFiles, ResultsNotes, ResultsStatus } from './ResultsSections';
import { doneSteps, filesAnswer, pickerLabel } from './resultsModel';

/**
 * Sections of the Results page.
 * @example
 * const section = 'notes';
 */
export type ResultsSection = 'val' | 'notes' | 'values' | 'files';

/**
 * Props for {@link ResultsPage}.
 * @example
 * // <ResultsPage {...props} />
 */
export interface ResultsPageProps {
  accessToken?: string;
  onEditInConvert: () => void;
  onOpenRule: (code: string) => void;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/** Empty Results before any convert. */
function ResultsEmpty({ onEditInConvert }: { onEditInConvert: () => void }) {
  return (
    <section
      aria-labelledby="results-empty-h"
      className="wp-panel wp-edge wp-tone-neutral flex flex-col items-start gap-3"
      style={{ padding: 'calc(40 * var(--px)) calc(24 * var(--px))' }}
      data-testid="results-empty"
    >
      <h2 id="results-empty-h" className="m-0 text-2xl font-semibold leading-[1.3]">
        {WORK_COPY.resultsEmptyTitle}
      </h2>
      <p className="m-0 text-secondary-text">{WORK_COPY.resultsEmptyBody}</p>
      <button
        type="button"
        className="wp-btn wp-btn--primary"
        onClick={onEditInConvert}
      >
        {WORK_COPY.convertAReport}
      </button>
    </section>
  );
}

/** Heading, report picker and Edit in Convert. */
function ResultsHead({
  store,
  report,
  onPick,
  onEditInConvert,
}: {
  store: WorkState;
  report: WorkReport | null;
  onPick: (id: string) => void;
  onEditInConvert: () => void;
}) {
  return (
    <div className="wp-head">
      <div>
        <h1 id="results-title" className="wp-h1">
          {WORK_COPY.resultsTitle}
        </h1>
        <p className="wp-sub1">{WORK_COPY.resultsSub}</p>
      </div>
      <div className="wp-head__actions">
        {report ? (
          <select
            className="wp-in"
            style={{ width: 'calc(280 * var(--px))' }}
            aria-label={WORK_COPY.reportToReview}
            value={report.id}
            onChange={(event) => onPick(event.target.value)}
            data-testid="results-report-select"
          >
            {store.reports.map((item) => (
              <option key={item.id} value={item.id}>
                {pickerLabel(item)}
              </option>
            ))}
          </select>
        ) : null}
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          onClick={onEditInConvert}
          data-testid="results-edit-in-convert"
        >
          {WORK_COPY.editInConvert}
        </button>
      </div>
    </div>
  );
}

/** Tag tone of the validation count. */
function validationTone(report: WorkReport): string {
  if (report.outcome === 'failed' || resultStage(report) === 'invalid') {
    return 'wp-tag--error';
  }
  return resultStage(report) === 'valid' ? 'wp-tag--success' : 'wp-tag--warning';
}

/** Left edge of a section: blue while open. */
function edge(open: boolean): string {
  return `wp-panel wp-edge ${open ? 'wp-tone-info' : 'wp-tone-neutral'}`;
}

/** Count notes of one level. */
function countLevel(notes: WorkNote[], level: WorkNote['level']): number {
  return notes.filter((note) => note.level === level).length;
}

/** Way to the Breakdown page, with the number of TAC groups. */
function BreakdownRow({
  report,
  onNavigate,
}: {
  report: WorkReport;
  onNavigate: (view: AppView) => void;
}) {
  const count = useMemo(() => breakdown(report).groups.length, [report]);
  return (
    <section className={edge(false)}>
      <h2 className="m-0 text-base font-medium">
        <ShellLink
          view="breakdown"
          onNavigate={onNavigate}
          className="wp-acc wp-acc--tall wp-acc--link"
          data-testid="results-breakdown"
        >
          <span className="wp-tag wp-tag--muted">{count}</span>
          <span className="wp-acc__label">
            <span className="wp-acc__kicker">{BREAKDOWN_COPY.title}</span>
            <span className="wp-acc__answer">{BREAKDOWN_COPY.rowAnswer}</span>
          </span>
          <WorkIcon name="next" />
        </ShellLink>
      </h2>
    </section>
  );
}

/** Values of an uploaded file: it has no TAC to set against its groups. */
function FileValues(props: {
  report: WorkReport;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { groups } = props.report;
  return (
    <section className={edge(props.isOpen)}>
      <WorkAccordion
        id="results-values"
        as="h2"
        open={props.isOpen}
        onToggle={props.onToggle}
        tag={<span className="wp-tag wp-tag--muted">{groups.length}</span>}
        label={WORK_COPY.decoded}
        answer={groups.length > 0 ? WORK_COPY.fileValues : WORK_COPY.fileValuesLater}
        testId="results-acc-values"
      >
        <dl className="wp-rbody wp-dl" data-testid="decode-segments">
          {groups.map((group) => (
            <div key={group.id} className="contents">
              <dt>{group.tac}</dt>
              <dd>{group.words}</dd>
            </div>
          ))}
        </dl>
      </WorkAccordion>
    </section>
  );
}

/**
 * Results page.
 * @example
 * // <ResultsPage onEditInConvert={() => {}} onOpenRule={() => {}} onNavigate={() => {}} />
 */
export function ResultsPage({
  accessToken,
  onEditInConvert,
  onOpenRule,
  onNavigate,
}: ResultsPageProps) {
  const store = useWorkStore();
  const backend = useMemo(() => historyBackend(accessToken), [accessToken]);
  const run = useConvertRun(backend, accessToken);
  const [open, setOpen] = useState<ResultsSection | null>(null);
  const report = activeReport(store) ?? store.reports[0] ?? null;
  const toggle = (section: ResultsSection) =>
    setOpen((current) => (current === section ? null : section));
  const head = (
    <ResultsHead
      store={store}
      report={report}
      onEditInConvert={onEditInConvert}
      onPick={(id) => setWorkState({ activeId: id })}
    />
  );

  if (!report) {
    return (
      <main
        className="wp-page"
        data-testid="results-page"
        aria-labelledby="results-title"
      >
        {head}
        <ResultsEmpty onEditInConvert={onEditInConvert} />
      </main>
    );
  }

  const done = doneSteps(report);
  const validate = () => void run.validate([report]);

  return (
    <main
      className="wp-page"
      data-testid="results-page"
      aria-labelledby="results-title"
    >
      {head}
      <ResultsStatus
        report={report}
        validating={run.validating}
        onValidate={validate}
        onEdit={onEditInConvert}
        onDownload={() => downloadReportXml(report)}
      />
      <div className="flex flex-col gap-2">
        <section className={edge(open === 'val')}>
          <WorkAccordion
            id="results-val"
            as="h2"
            open={open === 'val'}
            onToggle={() => toggle('val')}
            tag={
              <span className={`wp-tag ${validationTone(report)}`}>
                {stepsTag(done)}
              </span>
            }
            label={WORK_COPY.validation}
            answer={validationAnswer(done)}
            testId="results-acc-validation"
          >
            <div className="wp-rbody">
              <ReportSteps
                report={report}
                validating={run.validating}
                className="mb-3"
                testId="results-steps"
              />
              {report.outcome === 'converted' && resultStage(report) === 'converted' ? (
                <button
                  type="button"
                  className="wp-btn"
                  onClick={validate}
                  aria-disabled={run.validating}
                >
                  {WORK_COPY.validate}
                </button>
              ) : null}
            </div>
          </WorkAccordion>
        </section>
        <section className={edge(open === 'notes')}>
          <WorkAccordion
            id="results-notes"
            as="h2"
            open={open === 'notes'}
            onToggle={() => toggle('notes')}
            tag={<span className="wp-tag wp-tag--info">{report.notes.length}</span>}
            label={WORK_COPY.notes}
            answer={notesAnswer(
              countLevel(report.notes, 'error'),
              countLevel(report.notes, 'warning'),
              countLevel(report.notes, 'info'),
            )}
            testId="results-acc-notes"
          >
            <div className="wp-rbody">
              <ResultsNotes report={report} onOpenRule={onOpenRule} />
            </div>
          </WorkAccordion>
        </section>
        {report.tac === '' ? (
          <FileValues
            report={report}
            isOpen={open === 'values'}
            onToggle={() => toggle('values')}
          />
        ) : (
          <BreakdownRow report={report} onNavigate={onNavigate} />
        )}
        <section className={edge(open === 'files')}>
          <WorkAccordion
            id="results-files"
            as="h2"
            open={open === 'files'}
            onToggle={() => toggle('files')}
            tag={<span className="wp-tag wp-tag--muted wp-mono">&lt;/&gt;</span>}
            label={WORK_COPY.files}
            answer={filesAnswer(report)}
            testId="results-acc-files"
          >
            <ResultsFiles key={report.id} report={report} />
          </WorkAccordion>
        </section>
      </div>
    </main>
  );
}
