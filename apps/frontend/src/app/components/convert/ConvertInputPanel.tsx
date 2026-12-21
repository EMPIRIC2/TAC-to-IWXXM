/**
 * Convert input panel: the TAC report heading with the detected type, the
 * Examples select, the report text, and New TAC · Convert · Download latest.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkTip } from '../workpages/WorkTip';

/**
 * Props for {@link ConvertInputPanel}.
 * @example
 * // <ConvertInputPanel {...props} />
 */
export interface ConvertInputPanelProps {
  text: string;
  detected: string;
  failed: boolean;
  working: boolean;
  canDownload: boolean;
  inputError: string | null;
  /** Refused or unreadable service answer; stays until the next convert. */
  serviceError?: string | null;
  onText: (text: string) => void;
  onExample: (id: string) => void;
  onReset: () => void;
  onConvert: () => void;
  onDownloadLatest: () => void;
}

/** Example options, as the design lists them. */
const EXAMPLE_OPTIONS = [
  ['metar', 'METAR'],
  ['speci', 'SPECI'],
  ['taf', 'TAF'],
  ['sigmet', 'SIGMET'],
] as const;

/**
 * Report input panel.
 * @example
 * // <ConvertInputPanel text="" detected="METAR" … />
 */
export function ConvertInputPanel(props: ConvertInputPanelProps) {
  const { text, detected, failed, working, canDownload, inputError } = props;
  return (
    <section
      aria-labelledby="convert-in-h"
      className="wp-panel wp-edge wp-tone-neutral"
      data-testid="convert-input"
    >
      <div className="flex flex-wrap items-center gap-x-[0.714rem] gap-y-2 px-4 pt-3">
        <h2
          id="convert-in-h"
          className="m-0 shrink-0 whitespace-nowrap text-base font-medium"
        >
          <WorkTip term={WORK_COPY.tacTerm} tip={WORK_COPY.tacTip} />{' '}
          {WORK_COPY.reportHeading}
        </h2>
        {text.trim() !== '' && (
          <span
            className="wp-tag wp-tag--info-outline"
            data-testid="convert-detected-type"
          >
            {detected} {WORK_COPY.detected}
          </span>
        )}
        <select
          className="wp-in ml-auto w-auto"
          style={{ minHeight: 'calc(36 * var(--px))' }}
          aria-label={WORK_COPY.examplesLabel}
          value=""
          onChange={(event) => props.onExample(event.target.value)}
          disabled={working}
          data-testid="convert-examples"
        >
          <option value="">{WORK_COPY.examples}</option>
          {EXAMPLE_OPTIONS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="px-4 pt-[0.714rem] pb-4">
        <label htmlFor="convert-tac" className="wp-sr">
          {WORK_COPY.tacLabel}
        </label>
        <textarea
          id="convert-tac"
          className="wp-mono block w-full resize-y"
          spellCheck={false}
          value={text}
          onChange={(event) => props.onText(event.target.value)}
          readOnly={working}
          aria-invalid={failed || Boolean(inputError)}
          aria-describedby={inputError ? 'convert-tac-error' : undefined}
          data-testid="tac-editor"
          style={{
            boxSizing: 'border-box',
            minHeight: 'calc(150 * var(--px))',
            padding: 'calc(14 * var(--px)) calc(16 * var(--px))',
            border: failed
              ? '2px solid var(--error-solid)'
              : '1px solid var(--muted-foreground)',
            borderRadius: 2,
            background: 'var(--card)',
            color: 'var(--foreground)',
            fontSize: 'var(--report-font-size, 1rem)',
            lineHeight: 1.7,
          }}
        />
        {inputError ? (
          <p
            id="convert-tac-error"
            role="alert"
            className="wp-inline-error mt-2"
            data-testid="convert-input-error"
          >
            {inputError}
          </p>
        ) : null}
        {props.serviceError ? (
          <p
            role="alert"
            className="wp-inline-error mt-2"
            data-testid="convert-service-error"
          >
            {props.serviceError}
          </p>
        ) : null}
      </div>
      <div className="wp-in-actions grid grid-cols-3 border-t border-border">
        <button
          type="button"
          className="wp-btn border-0"
          style={{ minHeight: 'calc(52 * var(--px))' }}
          onClick={props.onReset}
          disabled={working}
          data-testid="convert-new-tac"
        >
          {WORK_COPY.newTac}
        </button>
        <button
          type="button"
          className="wp-btn wp-btn--primary border-0"
          style={{
            minHeight: 'calc(52 * var(--px))',
            fontSize: 'calc(13 * var(--px))',
          }}
          onClick={props.onConvert}
          // aria-disabled, not disabled: the focused button keeps focus while it works.
          aria-disabled={working}
          data-testid="convert-button"
        >
          {working ? WORK_COPY.converting : WORK_COPY.convert}
        </button>
        <button
          type="button"
          className="wp-btn border-0"
          style={{ minHeight: 'calc(52 * var(--px))' }}
          onClick={props.onDownloadLatest}
          disabled={!canDownload}
          data-testid="convert-download-latest"
        >
          {WORK_COPY.downloadLatest}
        </button>
      </div>
    </section>
  );
}
