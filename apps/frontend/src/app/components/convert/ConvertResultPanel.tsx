/**
 * Convert result panel: the strip (converted, passed or not valid) and five
 * sections — Notes, Decoded, IWXXM, Validation, Files — one open at a time.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import type { WorkReport } from '@/models/workReport';
import { prettyPrintXml } from '@/utils/prettyXml';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkAccordion } from '../workpages/WorkAccordion';
import { WorkIcon } from '../workpages/WorkIcons';
import { ReportSteps } from '../workpages/WorkSteps';
import { WorkTip } from '../workpages/WorkTip';
import { ConvertFilesList, type FilesActions } from './ConvertFilesList';
import {
  notesSummary,
  plainNotes,
  profileEdition,
  resultStage,
  resultStrip,
  validationSummary,
  xmlHint,
} from './convertResultModel';

/**
 * Sections of the result panel.
 * @example
 * const section = 'xml';
 */
export type ResultSection = 'notes' | 'dec' | 'xml' | 'val' | 'files';

/**
 * Props for {@link ConvertResultPanel}.
 * @example
 * // <ConvertResultPanel {...props} />
 */
export interface ConvertResultPanelProps extends FilesActions {
  report: WorkReport;
  files: WorkReport[];
  open: ResultSection | null;
  onToggle: (section: ResultSection) => void;
  validating: boolean;
  onValidate: () => void;
  onCopy: () => void;
  onReview: () => void;
  onSend: () => void;
  onOpenRule: (code: string) => void;
}

/** Rule code that opens Rule catalogs. */
function RuleLink({
  code,
  onOpenRule,
}: {
  code: string;
  onOpenRule: (code: string) => void;
}) {
  return (
    <button
      type="button"
      className="wp-mono cursor-pointer border-0 bg-transparent p-0 text-link underline"
      style={{ fontSize: '0.875rem', fontWeight: 400 }}
      onClick={() => onOpenRule(code)}
    >
      {code}
    </button>
  );
}

/** Strip buttons for each stage. */
function StripActions(props: ConvertResultPanelProps) {
  const stage = resultStage(props.report);
  return (
    <div className="wp-strip__actions">
      <button
        type="button"
        className="wp-btn wp-btn--on-strip"
        onClick={props.onReview}
        data-testid="convert-review-results"
      >
        {WORK_COPY.reviewInResults}
      </button>
      {stage === 'valid' ? (
        <>
          <button
            type="button"
            className="wp-btn wp-btn--on-solid"
            onClick={() => props.onDownload(props.report)}
            data-testid="convert-download-xml"
          >
            {WORK_COPY.downloadXml}
          </button>
          <button
            type="button"
            className="wp-btn wp-btn--on-solid"
            onClick={props.onSend}
            data-testid="convert-send"
          >
            {WORK_COPY.send}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="wp-btn"
            onClick={props.onCopy}
            data-testid="convert-copy-xml"
          >
            {WORK_COPY.copyXml}
          </button>
          <button
            type="button"
            className="wp-btn wp-btn--primary"
            onClick={props.onValidate}
            aria-disabled={props.validating}
            data-testid="validate-iwxxm-report"
          >
            {props.validating ? WORK_COPY.validating : WORK_COPY.validate}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Result of a converted report.
 * @example
 * // <ConvertResultPanel report={report} files={[report]} open="val" … />
 */
export function ConvertResultPanel(props: ConvertResultPanelProps) {
  const { report, open, onToggle } = props;
  const strip = resultStrip(report);
  const notes = plainNotes(report);
  const validation = validationSummary(report);
  return (
    <section
      aria-labelledby="convert-out-h"
      className={`wp-panel wp-edge wp-tone-${strip.tone}`}
      data-testid="convert-result"
      data-stage={resultStage(report)}
    >
      <div className="wp-strip" data-testid="convert-status-strip">
        <WorkIcon name={strip.icon} size={24} strokeWidth={2.4} />
        <div className="wp-strip__text" role="status">
          <h2 id="convert-out-h" className="wp-strip__title">
            {strip.title}
          </h2>
          <p className="wp-strip__sub">{strip.sub}</p>
        </div>
        <StripActions {...props} />
      </div>
      <WorkAccordion
        id="convert-notes"
        open={open === 'notes'}
        onToggle={() => onToggle('notes')}
        tag={<span className="wp-tag wp-tag--info">{notes.length}</span>}
        label={WORK_COPY.notes}
        hint={notesSummary(report)}
        testId="convert-acc-notes"
      >
        <div className="wp-cbody">
          {notes.length ? (
            <ul className="wp-list">
              {notes.map((note) => (
                <li key={`${note.code}-${note.message}`} className="wp-li">
                  <span className="grow">{note.message}</span>
                  <RuleLink code={note.code} onOpenRule={props.onOpenRule} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0">{WORK_COPY.noNotes}</p>
          )}
        </div>
      </WorkAccordion>
      <WorkAccordion
        id="convert-dec"
        open={open === 'dec'}
        onToggle={() => onToggle('dec')}
        tag={<span className="wp-tag wp-tag--muted">{report.groups.length}</span>}
        label={WORK_COPY.decoded}
        hint={WORK_COPY.decodedHint}
        ruled
        testId="convert-acc-decoded"
      >
        <div className="wp-cbody">
          <dl className="wp-dl" data-testid="decode-segments">
            {report.groups.map((group) => (
              <div key={group.id} className="contents">
                <dt>{group.tac}</dt>
                <dd>{group.words}</dd>
              </div>
            ))}
          </dl>
          <p className="wp-small mt-[0.714rem] mb-0">
            {WORK_COPY.profileLabel}{' '}
            <WorkTip term={WORK_COPY.annex3} tip={WORK_COPY.annex3Tip} />{' '}
            {profileEdition(report.semanticProfile)}
          </p>
        </div>
      </WorkAccordion>
      <WorkAccordion
        id="convert-xml"
        open={open === 'xml'}
        onToggle={() => onToggle('xml')}
        tag={<span className="wp-tag wp-tag--muted wp-mono">&lt;/&gt;</span>}
        label={WORK_COPY.iwxxm}
        hint={xmlHint(report)}
        ruled
        testId="convert-acc-xml"
      >
        <div className="wp-cbody">
          <pre
            className="wp-code wp-code--tall"
            data-testid="iwxxm-preview-xml"
            tabIndex={0}
          >
            {prettyPrintXml(String(report.xml))}
          </pre>
        </div>
      </WorkAccordion>
      <WorkAccordion
        id="convert-val"
        open={open === 'val'}
        onToggle={() => onToggle('val')}
        tag={
          <span className={`wp-tag wp-tag--${validation.tone}`}>{validation.tag}</span>
        }
        label={WORK_COPY.validation}
        hint={validation.hint}
        ruled
        testId="convert-acc-validation"
      >
        <div className="wp-cbody">
          <ReportSteps
            report={report}
            validating={props.validating}
            testId="convert-validation-steps"
          />
          {report.validation.messages.length ? (
            <ul className="wp-list mt-3" data-testid="convert-validation-messages">
              {report.validation.messages.map((message) => (
                <li key={message} className="wp-li">
                  {message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </WorkAccordion>
      <WorkAccordion
        id="convert-files"
        open={open === 'files'}
        onToggle={() => onToggle('files')}
        tag={<span className="wp-tag wp-tag--muted">{props.files.length}</span>}
        label={WORK_COPY.files}
        hint={WORK_COPY.filesHint}
        ruled
        testId="convert-acc-files"
      >
        <div className="wp-cbody">
          <ConvertFilesList
            files={props.files}
            onDownload={props.onDownload}
            onRemove={props.onRemove}
            onZip={props.onZip}
          />
        </div>
      </WorkAccordion>
    </section>
  );
}
