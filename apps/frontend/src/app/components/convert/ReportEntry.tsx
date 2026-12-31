/**
 * One report in the input panel: type, Text, Form or Guided, examples, and the
 * text or the fields. All ways show and change the same report text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109 FR-111]
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { ENTRY_MODES, REPORT_TYPES, type EntryMode } from '@/models/workReport';
import { FORM_COPY, reportRemoved } from '@/utils/convertFormCopy';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { canRepeat, fromBulletin, typeOf } from '@/utils/reportList';
import type { TacProduct } from '@/utils/tacProduct';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkTip } from '../workpages/WorkTip';
import { ReportForm } from './form/ReportForm';

export type { EntryMode };

const MODE_NAMES: Record<EntryMode, string> = {
  text: FORM_COPY.modeText,
  form: FORM_COPY.modeForm,
  guided: GUIDED_COPY.modeGuided,
};

/**
 * Props for {@link ReportEntry}.
 * @example
 * // <ReportEntry tac="" type="METAR" mode="text" examples={{}} … />
 */
export interface ReportEntryProps {
  tac: string;
  /** Type for an empty report; the text decides when it names one. */
  type: TacProduct;
  mode: EntryMode;
  /** Bearer token of the signed-in operator. */
  accessToken?: string;
  /** Example report of each type that has one. */
  examples: Readonly<Partial<Record<TacProduct, string>>>;
  onChange: (tac: string, type: TacProduct) => void;
  onMode: (mode: EntryMode) => void;
  /** Whether the text has more reports; then a type that stands alone is not offered. */
  hasMore?: boolean;
  /** Button after the ways to enter a report. */
  action?: ReactNode;
  /** Row below the heading. */
  tabs?: ReactNode;
  /** Changes when the form must start again. */
  formKey?: string;
  /** Field that the form starts at. */
  startAt?: string | null;
  /** Place that the text box selects. */
  range?: { start: number; end: number } | null;
  /** Message about the text. */
  errorId?: string;
  /** Load an example as a new text; without it, it takes the place of the report. */
  onExample?: (type: TacProduct) => void;
}

/** Whether two types have the same groups, so only the first word changes. */
function isPair(...types: TacProduct[]): boolean {
  return types.every((type) => type === 'METAR' || type === 'SPECI');
}

/** The report as text. */
function ReportText({
  tac,
  range,
  errorId,
  onText,
}: {
  tac: string;
  range: { start: number; end: number } | null;
  errorId: string | undefined;
  onText: (text: string) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (range) {
      box.current?.focus();
      box.current?.setSelectionRange(range.start, range.end);
    }
  }, [range]);
  return (
    <div className="tf-text">
      <label htmlFor="report-text" className="wp-sr">
        {WORK_COPY.tacLabel}
      </label>
      <textarea
        ref={box}
        id="report-text"
        className="wp-mono tf-textarea"
        spellCheck={false}
        value={tac}
        aria-invalid={errorId !== undefined}
        aria-describedby={errorId}
        onChange={(event) => onText(event.target.value)}
        data-testid="tac-editor"
      />
    </div>
  );
}

/**
 * Report type, entry way, examples, and the report itself.
 * @example
 * // <ReportEntry tac={tac} type="METAR" mode="form" … />
 */
export function ReportEntry(props: ReportEntryProps) {
  const { tac, mode } = props;
  const type = typeOf(tac, props.type);
  const [removed, setRemoved] = useState<{
    tac: string;
    type: TacProduct;
    left: string;
  } | null>(null);
  const put = (text: string) => {
    const next = fromBulletin(text);
    props.onChange(next, typeOf(next, type));
  };
  const pickType = (next: TacProduct) => {
    if (isPair(type, next)) {
      setRemoved(null);
      props.onChange(tac.replace(/\b(?:METAR|SPECI)\b/i, next), next);
      return;
    }
    // Between other reports an empty report still needs its place.
    const left = props.hasMore ? `${next}=` : '';
    setRemoved(tac.trim() === '' ? null : { tac, type, left });
    props.onChange(left, next);
  };
  const isOffered = (name: TacProduct) => !props.hasMore || canRepeat(name);
  const examples = Object.keys(props.examples) as TacProduct[];
  const pickExample = (name: TacProduct) => {
    setRemoved(null);
    if (props.onExample) {
      props.onExample(name);
      return;
    }
    put(props.examples[name] as string);
  };
  return (
    <>
      <div className="tf-head">
        <h2 className="tf-head__title">
          <WorkTip term={WORK_COPY.tacTerm} tip={WORK_COPY.tacTip} />{' '}
          {WORK_COPY.reportHeading}
        </h2>
        <select
          id="convert-report-type"
          className="wp-in tf-select"
          aria-label={FORM_COPY.typeLabel}
          value={type}
          onChange={(event) => pickType(event.target.value as TacProduct)}
        >
          {REPORT_TYPES.filter(isOffered).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <div role="group" aria-label={FORM_COPY.modeLabel} className="tf-modes">
          {ENTRY_MODES.map((id) => (
            <button
              key={id}
              type="button"
              className="wp-seg"
              aria-pressed={mode === id}
              onClick={() => props.onMode(id)}
            >
              {MODE_NAMES[id]}
            </button>
          ))}
        </div>
        <span className="tf-head__end">{props.action}</span>
        <select
          className="wp-in tf-select"
          aria-label={WORK_COPY.examplesLabel}
          value=""
          onChange={(event) => pickExample(event.target.value as TacProduct)}
          data-testid="convert-examples"
        >
          <option value="">{WORK_COPY.examples}</option>
          {examples.filter(isOffered).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {props.tabs}
      {removed?.left === tac ? (
        <div className="tf-help tf-removed">
          <span role="status">{reportRemoved(removed.type)}</span>
          <button
            type="button"
            className="tf-chip tf-chip--strong"
            onClick={() => {
              setRemoved(null);
              props.onChange(removed.tac, removed.type);
            }}
          >
            {FORM_COPY.undo}
          </button>
        </div>
      ) : null}
      {mode === 'text' ? (
        <ReportText
          tac={tac}
          range={props.range ?? null}
          errorId={props.errorId}
          onText={put}
        />
      ) : (
        <ReportForm
          key={props.formKey}
          type={type}
          tac={tac}
          accessToken={props.accessToken}
          isGuided={mode === 'guided'}
          startAt={props.startAt ?? null}
          onChange={(text) => props.onChange(text, type)}
          onPasteReport={put}
        />
      )}
    </>
  );
}
