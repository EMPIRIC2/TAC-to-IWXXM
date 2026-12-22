/**
 * Results page: one report at a time — the status, the five validation
 * steps, notes with Show group, each decoded group with its IWXXM element,
 * and the IWXXM and raw TAC files.
 * [Corpus: ui-style §Results] [Corpus: fr FR-087] [Corpus: journeys UJ-UIR-202]
 */
import { useEffect, useMemo, useState } from 'react';

import { useConvertRun } from '@/hooks/useConvertRun';
import { useWorkStore } from '@/hooks/useWorkStore';
import type { WorkNote, WorkReport } from '@/models/workReport';
import { historyBackend } from '@/utils/historyBackend';
import { downloadReportXml } from '@/utils/workDownloads';
import {
  WORK_COPY,
  groupsAnswer,
  notesAnswer,
  stepsTag,
  validationAnswer,
} from '@/utils/workPagesCopy';
import { activeReport, setWorkState, type WorkState } from '@/utils/workStore';
import { WorkAccordion } from '../workpages/WorkAccordion';
import { ReportSteps } from '../workpages/WorkSteps';
import { resultStage } from '../convert/convertResultModel';
import { ResultsGroups } from './ResultsGroups';
import { ResultsFiles, ResultsNotes, ResultsStatus } from './ResultsSections';
import {
  doneSteps,
  filesAnswer,
  groupOfNote,
  notesByGroup,
  pickerLabel,
} from './resultsModel';

/**
 * Sections of the Results page.
 * @example
 * const section = 'grp';
 */
export type ResultsSection = 'val' | 'notes' | 'grp' | 'files';

/**
 * Props for {@link ResultsPage}.
 * @example
 * // <ResultsPage {...props} />
 */
export interface ResultsPageProps {
  accessToken?: string;
  onEditInConvert: () => void;
  onSend: () => void;
  onOpenRule: (code: string) => void;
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

/**
 * Results page.
 * @example
 * // <ResultsPage onEditInConvert={() => {}} onSend={() => {}} onOpenRule={() => {}} />
 */
export function ResultsPage({
  accessToken,
  onEditInConvert,
  onSend,
  onOpenRule,
}: ResultsPageProps) {
  const store = useWorkStore();
  const backend = useMemo(() => historyBackend(accessToken), [accessToken]);
  const run = useConvertRun(backend, accessToken);
  const [open, setOpen] = useState<ResultsSection | null>(null);
  const [group, setGroup] = useState<number | null>(null);
  const [scrollTo, setScrollTo] = useState<number | null>(null);
  useEffect(() => {
    if (scrollTo !== null) {
      document
        .getElementById(`results-group-${scrollTo}`)
        ?.scrollIntoView({ block: 'center' });
    }
  }, [scrollTo]);
  const report = activeReport(store) ?? store.reports[0] ?? null;
  const notesMap = useMemo(
    () => (report ? notesByGroup(report) : new Map<number, WorkNote[]>()),
    [report],
  );
  const toggle = (section: ResultsSection) =>
    setOpen((current) => (current === section ? null : section));
  const head = (
    <ResultsHead
      store={store}
      report={report}
      onEditInConvert={onEditInConvert}
      onPick={(id) => {
        setGroup(null);
        setWorkState({ activeId: id });
      }}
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
  const showGroup = (id: number) => {
    setOpen('grp');
    setGroup(id);
    setScrollTo(id);
  };
  const validate = () => void run.validate(report);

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
        onSend={onSend}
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
              <ResultsNotes
                notes={report.notes}
                groupOf={(note) => groupOfNote(note, report.groups)?.id}
                onShowGroup={showGroup}
              />
            </div>
          </WorkAccordion>
        </section>
        <section className={edge(open === 'grp')}>
          <WorkAccordion
            id="results-grp"
            as="h2"
            open={open === 'grp'}
            onToggle={() => toggle('grp')}
            tag={<span className="wp-tag wp-tag--muted">{report.groups.length}</span>}
            label={WORK_COPY.decodedGroups}
            answer={groupsAnswer(
              report.groups.length,
              report.groups.filter((item) => item.undecoded).length,
            )}
            testId="results-acc-groups"
          >
            <ResultsGroups
              groups={report.groups}
              notes={notesMap}
              selected={group}
              onSelect={setGroup}
              onOpenRule={onOpenRule}
            />
          </WorkAccordion>
        </section>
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
