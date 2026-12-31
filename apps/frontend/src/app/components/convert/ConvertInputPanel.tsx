/**
 * Convert input panel: the report entry with its tabs, the messages about the
 * input, and New TAC · Convert · Download latest.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-111]
 */
import type { ReportList } from '@/hooks/useReportList';
import { useReportErrors } from '@/hooks/useReportErrors';
import { CONVERT_EXAMPLES } from '@/utils/convertExamples';
import { convertLabel, GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { canRepeat, type ReportSlice } from '@/utils/reportList';
import type { TacProduct } from '@/utils/tacProduct';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { ReportEntry } from './ReportEntry';
import { ReportTabs } from './ReportTabs';

/**
 * Props for {@link ConvertInputPanel}.
 * @example
 * // <ConvertInputPanel text={text} list={list} … />
 */
export interface ConvertInputPanelProps {
  text: string;
  list: ReportList;
  /** Bearer token of the signed-in operator. */
  accessToken?: string;
  /** Number of reports that a run has still to convert. */
  left: number;
  isRunning: boolean;
  canDownload: boolean;
  inputError: string | null;
  /** Refused or unreadable service answer; stays until the next convert. */
  serviceError: string | null;
  /** Any change of the text. */
  onEdit: () => void;
  onExample: (type: TacProduct) => void;
  onReset: () => void;
  onConvert: () => void;
  onDownloadLatest: () => void;
}

/** New TAC, Convert, Download latest. */
function Actions(props: ConvertInputPanelProps) {
  const { isRunning, left, list, text } = props;
  const isDone = left === 0 && text.trim() !== '';
  return (
    <div className="wp-in-actions tq-actions">
      <button
        type="button"
        className="wp-btn"
        onClick={props.onReset}
        data-testid="convert-new-tac"
      >
        {WORK_COPY.newTac}
      </button>
      <button
        type="button"
        className="wp-btn wp-btn--primary tq-convert"
        onClick={props.onConvert}
        // aria-disabled, not disabled: the focused button keeps focus while it works.
        aria-disabled={isRunning || isDone}
        data-testid="convert-button"
      >
        {isRunning ? WORK_COPY.converting : convertLabel(left, list.reports.length)}
      </button>
      <button
        type="button"
        className="wp-btn"
        onClick={props.onDownloadLatest}
        disabled={!props.canDownload}
        data-testid="convert-download-latest"
      >
        {WORK_COPY.downloadLatest}
      </button>
    </div>
  );
}

/**
 * Report input panel.
 * @example
 * // <ConvertInputPanel text={text} list={list} … />
 */
export function ConvertInputPanel(props: ConvertInputPanelProps) {
  const { list, text, isRunning } = props;
  const { mode, reports, index, hasTabs } = list;
  const errors = useReportErrors(reports, hasTabs, props.accessToken);
  const report = reports[index] as ReportSlice;
  const canAdd = mode !== 'text' && reports.length === 1 && canRepeat(report.type);
  const messages = [
    ['convert-input-error', props.inputError],
    ['convert-service-error', props.serviceError],
  ] as const;
  return (
    <section
      aria-label={GUIDED_COPY.input}
      className="wp-panel wp-edge wp-tone-neutral tq-panel"
      data-testid="convert-input"
    >
      <ReportEntry
        tac={mode === 'text' ? text : report.text}
        type={report.type}
        mode={mode}
        accessToken={props.accessToken}
        examples={CONVERT_EXAMPLES}
        hasMore={hasTabs}
        formKey={list.formKey}
        startAt={list.startAt}
        range={list.range}
        errorId={props.inputError ? 'convert-input-error' : undefined}
        onChange={(tac, type) => {
          props.onEdit();
          list.change(tac, type);
        }}
        onExample={hasTabs ? undefined : props.onExample}
        onMode={list.setMode}
        action={
          canAdd ? (
            <button
              type="button"
              className="wp-btn wp-btn--ghost"
              disabled={isRunning}
              onClick={list.add}
            >
              {GUIDED_COPY.addReport}
            </button>
          ) : null
        }
        tabs={
          hasTabs ? (
            <ReportTabs
              reports={reports}
              index={index}
              errors={errors}
              isRunning={isRunning}
              onPick={list.pick}
              onAdd={list.add}
              onRemove={list.remove}
            />
          ) : null
        }
      />
      {messages.map(([id, message]) =>
        message ? (
          <p
            key={id}
            id={id}
            role="alert"
            className="wp-inline-error tq-error"
            data-testid={id}
          >
            {message}
          </p>
        ) : null,
      )}
      <Actions {...props} />
    </section>
  );
}
