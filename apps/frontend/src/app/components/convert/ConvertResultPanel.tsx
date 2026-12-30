/**
 * Convert result panel: the strip, one row for each report, and Validation.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-111]
 */
import { useState } from 'react';

import type { WorkReport } from '@/models/workReport';
import { GUIDED_COPY, validateLabel } from '@/utils/convertGuidedCopy';
import { convertedOf, type ReportRow } from '@/utils/convertRows';
import { reportName } from '@/utils/reportName';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkAccordion } from '../workpages/WorkAccordion';
import { WorkIcon } from '../workpages/WorkIcons';
import { ReportSteps } from '../workpages/WorkSteps';
import {
  leastChecked,
  resultStage,
  resultStrip,
  validationSummary,
} from './convertResultModel';
import { fixPlace, rowLook } from './rowLook';

/**
 * Props for {@link ConvertResultPanel}.
 * @example
 * // <ConvertResultPanel rows={rows} validating={false} … />
 */
export interface ConvertResultPanelProps {
  rows: ReportRow[];
  /** Whether a run goes on, also for reports that are no longer in the text. */
  isRunning: boolean;
  validating: boolean;
  onStop: () => void;
  /** Validate the files that have not passed. */
  onValidate: (reports: WorkReport[]) => void;
  onDownload: (reports: WorkReport[]) => void;
  /** Open Results at the first converted report. */
  onReview: (report: WorkReport) => void;
  onBreakdown: (report: WorkReport) => void;
  onFix: (row: ReportRow) => void;
}

/** Buttons of the strip. */
function StripActions(props: ConvertResultPanelProps) {
  const done = convertedOf(props.rows);
  const first = done[0];
  if (props.isRunning) {
    return (
      <button
        type="button"
        className="wp-btn"
        onClick={props.onStop}
        data-testid="convert-stop"
      >
        {GUIDED_COPY.stop}
      </button>
    );
  }
  if (!first) {
    return null;
  }
  const open = done.filter((report) => report.validation.state !== 'passed');
  return (
    <>
      <button
        type="button"
        className="wp-btn wp-btn--on-strip"
        onClick={() => props.onReview(first)}
        data-testid="convert-review-results"
      >
        {WORK_COPY.reviewInResults}
      </button>
      {open.length === 0 ? (
        <button
          type="button"
          className="wp-btn wp-btn--on-solid"
          onClick={() => props.onDownload(done)}
          data-testid={done.length > 1 ? 'download-zip-button' : 'convert-download-xml'}
        >
          {done.length > 1 ? WORK_COPY.downloadZip : WORK_COPY.downloadXml}
        </button>
      ) : (
        <button
          type="button"
          className="wp-btn wp-btn--primary"
          onClick={() => props.onValidate(open)}
          aria-disabled={props.validating}
          data-testid="validate-iwxxm-report"
        >
          {props.validating ? WORK_COPY.validating : validateLabel(open.length)}
        </button>
      )}
    </>
  );
}

/** Name of a report in its row; an uploaded file has only a file name. */
function rowName({ type, text, report }: ReportRow): [string, string] {
  if (text === '') {
    return [(report as WorkReport).source, type];
  }
  const { place, time } = reportName(type, text);
  return place ? [place, `${type} ${time}`.trim()] : [type, time];
}

/** One report: its state, its name, and what to do with it. */
function Row({
  row,
  isRunning,
  onBreakdown,
  onFix,
}: Pick<ConvertResultPanelProps, 'onBreakdown' | 'onFix'> & {
  row: ReportRow;
  isRunning: boolean;
}) {
  const look = rowLook(row);
  const [name, detail] = rowName(row);
  const { report } = row;
  const isConverted = row.state === 'converted' && report !== null && row.text !== '';
  return (
    <li className="tq-result" data-testid="convert-row" data-state={row.state}>
      <span className={`wp-tag wp-tag--${look.tone} tq-result__tag`}>
        <span aria-hidden="true">{look.mark} </span>
        {look.tag}
      </span>
      <span className="tq-result__name">
        <span className="wp-mono">{name}</span> <small>{detail}</small>
      </span>
      <span className="tq-result__note">{look.note}</span>
      <span className="tq-result__actions">
        {isConverted ? (
          <button
            type="button"
            className="wp-btn wp-btn--ghost"
            aria-label={`${GUIDED_COPY.breakdown}, ${name}`}
            onClick={() => onBreakdown(report)}
          >
            {GUIDED_COPY.breakdown}
          </button>
        ) : null}
        {!isRunning && fixPlace(row) ? (
          <button
            type="button"
            className="wp-btn"
            aria-label={`${GUIDED_COPY.fix} ${name}`}
            onClick={() => onFix(row)}
          >
            {GUIDED_COPY.fix}
          </button>
        ) : null}
      </span>
    </li>
  );
}

/** Steps of the files, and what the checks found. */
function Validation({
  reports,
  validating,
}: {
  reports: WorkReport[];
  validating: boolean;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const report = leastChecked(reports);
  const summary = validationSummary(report);
  const messages = reports.flatMap((one) =>
    one.validation.messages.map((message) => ({ name: one.outputName, message })),
  );
  return (
    <WorkAccordion
      id="convert-val"
      open={isOpen}
      onToggle={() => setIsOpen(!isOpen)}
      tag={<span className={`wp-tag wp-tag--${summary.tone}`}>{summary.tag}</span>}
      label={WORK_COPY.validation}
      hint={summary.hint}
      ruled
      testId="convert-acc-validation"
    >
      <div className="wp-cbody">
        <ReportSteps
          report={report}
          validating={validating}
          testId="convert-validation-steps"
        />
        {messages.length > 0 ? (
          <ul className="wp-list mt-3" data-testid="convert-validation-messages">
            {messages.map(({ name, message }) => (
              <li key={`${name} ${message}`} className="wp-li">
                {reports.length > 1 ? `${name}: ${message}` : message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </WorkAccordion>
  );
}

/** Stage of the panel for tests and styles. */
function stageOf(rows: ReportRow[], isRunning: boolean): string {
  const done = convertedOf(rows);
  if (isRunning) {
    return 'working';
  }
  return done.length > 0 ? resultStage(leastChecked(done)) : 'failed';
}

/**
 * Result of each report of the text.
 * @example
 * // <ConvertResultPanel rows={rows} validating={false} … />
 */
export function ConvertResultPanel(props: ConvertResultPanelProps) {
  const { rows, isRunning } = props;
  const strip = resultStrip(rows, isRunning);
  const done = convertedOf(rows);
  return (
    <section
      aria-labelledby="convert-out-h"
      className={`wp-panel wp-edge wp-tone-${strip.tone}`}
      data-testid="convert-result"
      data-stage={stageOf(rows, isRunning)}
    >
      <div className="wp-strip" data-testid="convert-status-strip">
        <WorkIcon name={strip.icon} size={24} strokeWidth={2.4} />
        <div className="wp-strip__text" role="status">
          <h2 id="convert-out-h" className="wp-strip__title">
            {strip.title}
          </h2>
          {strip.sub ? <p className="wp-strip__sub">{strip.sub}</p> : null}
        </div>
        <div className="wp-strip__actions">
          <StripActions {...props} />
        </div>
      </div>
      <ul aria-label={GUIDED_COPY.results} className="tq-results">
        {rows.map((row) => (
          <Row
            key={row.index}
            row={row}
            isRunning={isRunning}
            onBreakdown={props.onBreakdown}
            onFix={props.onFix}
          />
        ))}
      </ul>
      {done.length > 0 && !isRunning ? (
        <Validation reports={done} validating={props.validating} />
      ) : null}
    </section>
  );
}
