/**
 * Results parts: the status strip, the notes list and the file view.
 * [Corpus: ui-style §Results] [Corpus: fr FR-087]
 */
import { useState } from 'react';

import type { WorkNote, WorkReport } from '@/models/workReport';
import { prettyPrintXml } from '@/utils/prettyXml';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { resultStage } from '../convert/convertResultModel';
import { LEVEL_TAG, resultsStrip } from './resultsModel';

/** Strip actions for the report's stage. */
function StripActions(props: {
  report: WorkReport;
  validating: boolean;
  onValidate: () => void;
  onEdit: () => void;
  onDownload: () => void;
  onSend: () => void;
}) {
  const { report } = props;
  if (report.outcome === 'failed') {
    return (
      <button type="button" className="wp-btn wp-btn--primary" onClick={props.onEdit}>
        {WORK_COPY.editInConvert}
      </button>
    );
  }
  if (resultStage(report) === 'valid') {
    return (
      <>
        <button
          type="button"
          className="wp-btn wp-btn--on-solid"
          onClick={props.onDownload}
          data-testid="results-download-xml"
        >
          {WORK_COPY.downloadXml}
        </button>
        <button
          type="button"
          className="wp-btn wp-btn--on-solid"
          onClick={props.onSend}
          data-testid="results-send"
        >
          {WORK_COPY.send}
        </button>
      </>
    );
  }
  return (
    <button
      type="button"
      className="wp-btn wp-btn--primary"
      onClick={props.onValidate}
      aria-disabled={props.validating}
      data-testid="results-validate"
    >
      {props.validating ? WORK_COPY.validating : WORK_COPY.validate}
    </button>
  );
}

/**
 * Status strip of the report.
 * @example
 * // <ResultsStatus report={report} … />
 */
export function ResultsStatus(props: Parameters<typeof StripActions>[0]) {
  const strip = resultsStrip(props.report);
  return (
    <section
      aria-labelledby="results-st-h"
      className={`wp-panel wp-edge wp-tone-${strip.tone}`}
      data-testid="results-status"
    >
      <div className="wp-strip wp-strip--tall">
        <div className="wp-strip__text" role="status">
          <h2 id="results-st-h" className="wp-strip__title">
            {strip.title}
          </h2>
          <p className="wp-strip__sub">{strip.sub}</p>
        </div>
        <div className="wp-strip__actions">
          <StripActions {...props} />
        </div>
      </div>
    </section>
  );
}

/**
 * Notes of the report, each with Show group when it points at one.
 * @example
 * // <ResultsNotes notes={[]} groupOf={() => undefined} onShowGroup={() => {}} />
 */
export function ResultsNotes({
  notes,
  groupOf,
  onShowGroup,
}: {
  notes: WorkNote[];
  groupOf: (note: WorkNote) => number | undefined;
  onShowGroup: (id: number) => void;
}) {
  if (notes.length === 0) {
    return <p className="m-0">{WORK_COPY.noNotes}</p>;
  }
  return (
    <ul className="wp-list">
      {notes.map((note) => {
        const target = groupOf(note);
        const [tone, word] = LEVEL_TAG[note.level];
        return (
          <li
            key={`${note.code}-${note.message}`}
            className="wp-nrow"
            data-testid="results-note"
          >
            <span className={`wp-tag ${tone}`}>{word}</span>
            <span className="min-w-0" style={{ flex: '1 1 calc(220 * var(--px))' }}>
              {note.message}
              <span
                className="wp-mono wp-small block"
                style={{ overflowWrap: 'anywhere' }}
              >
                {note.code}
              </span>
            </span>
            {target !== undefined ? (
              <button
                type="button"
                className="wp-btn wp-btn--ghost"
                onClick={() => onShowGroup(target)}
                data-testid="results-show-group"
              >
                {WORK_COPY.showGroup}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * IWXXM or raw TAC of the report.
 * @example
 * // <ResultsFiles report={report} />
 */
export function ResultsFiles({ report }: { report: WorkReport }) {
  const [view, setView] = useState<'xml' | 'tac'>(report.xml ? 'xml' : 'tac');
  const shown = report.xml ? view : 'tac';
  const views = [
    ['xml', WORK_COPY.iwxxm],
    ['tac', WORK_COPY.rawTac],
  ] as const;
  return (
    <div className="wp-rbody">
      <div role="group" aria-label={WORK_COPY.fileToShow} className="mb-3 flex pl-px">
        {views.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="wp-seg"
            aria-pressed={shown === id}
            onClick={() => setView(id)}
            disabled={id === 'xml' && !report.xml}
            data-testid={`results-view-${id}`}
          >
            {label}
          </button>
        ))}
      </div>
      {shown === 'xml' ? (
        <pre
          className="wp-code wp-code--tall"
          tabIndex={0}
          data-testid="results-file-xml"
        >
          {prettyPrintXml(String(report.xml))}
        </pre>
      ) : (
        <p className="wp-raw wp-raw--muted" data-testid="results-file-tac">
          {report.tac}
        </p>
      )}
    </div>
  );
}
