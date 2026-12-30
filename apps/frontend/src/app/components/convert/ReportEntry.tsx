/**
 * One report in the input panel: type, Text or Form, examples, and the text
 * or the fields. Both ways show and change the same report text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { useState } from 'react';

import { FORM_COPY, reportRemoved } from '@/utils/convertFormCopy';
import { detectReportType, withoutHeading } from '@/utils/tacForm/detect';
import type { LineReportType } from '@/utils/tacForm/types';
import type { TacProduct } from '@/utils/tacProduct';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkTip } from '../workpages/WorkTip';
import { ReportForm } from './form/ReportForm';

/** Report types in the order of the design; its nine have a form. */
const REPORT_TYPES: readonly TacProduct[] = [
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
];
const LINE_TYPES: readonly string[] = ['METAR', 'SPECI', 'TAF'];

/**
 * Way to enter a report.
 * @example
 * // const mode: EntryMode = 'form';
 */
export type EntryMode = 'text' | 'form';

const MODES: readonly (readonly [EntryMode, string])[] = [
  ['text', FORM_COPY.modeText],
  ['form', FORM_COPY.modeForm],
];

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
  /** Example report of each type that has one. */
  examples: Readonly<Partial<Record<TacProduct, string>>>;
  onChange: (tac: string, type: TacProduct) => void;
  onMode: (mode: EntryMode) => void;
}

/** A METAR and a SPECI have the same groups, so only the first word changes. */
function asType(tac: string, now: TacProduct, next: TacProduct): string {
  const isPair = [now, next].every((type) => type === 'METAR' || type === 'SPECI');
  return isPair ? tac.replace(/\b(?:METAR|SPECI)\b/i, next) : '';
}

/**
 * Report type, entry way, examples, and the report itself.
 * @example
 * // <ReportEntry tac={tac} type="METAR" mode="form" … />
 */
export function ReportEntry(props: ReportEntryProps) {
  const { tac, mode } = props;
  const type = detectReportType(tac) ?? props.type;
  const [removed, setRemoved] = useState<{ tac: string; type: TacProduct } | null>(
    null,
  );
  const put = (text: string) => {
    const next = withoutHeading(text);
    props.onChange(next, detectReportType(next) ?? type);
  };
  const pickType = (next: TacProduct) => {
    const text = asType(tac, type, next);
    setRemoved(tac.trim() !== '' && text === '' ? { tac, type } : null);
    props.onChange(text, next);
  };
  return (
    <>
      <div className="tf-head">
        <h2 className="tf-head__title">
          <WorkTip term={WORK_COPY.tacTerm} tip={WORK_COPY.tacTip} />{' '}
          {WORK_COPY.reportHeading}
        </h2>
        <select
          className="wp-in tf-select"
          aria-label={FORM_COPY.typeLabel}
          value={type}
          onChange={(event) => pickType(event.target.value as TacProduct)}
        >
          {REPORT_TYPES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <div role="group" aria-label={FORM_COPY.modeLabel} className="tf-modes">
          {MODES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="wp-seg"
              aria-pressed={mode === id}
              onClick={() => props.onMode(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          className="wp-in tf-select tf-head__end"
          aria-label={WORK_COPY.examplesLabel}
          value=""
          onChange={(event) =>
            put(props.examples[event.target.value as TacProduct] as string)
          }
        >
          <option value="">{WORK_COPY.examples}</option>
          {Object.keys(props.examples).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {removed && tac === '' ? (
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
      {mode === 'form' && LINE_TYPES.includes(type) ? (
        <ReportForm
          type={type as LineReportType}
          tac={tac}
          onChange={(text) => props.onChange(text, type)}
          onPasteReport={put}
        />
      ) : (
        <div className="tf-text">
          <label htmlFor="report-text" className="wp-sr">
            {WORK_COPY.tacLabel}
          </label>
          <textarea
            id="report-text"
            className="wp-mono tf-textarea"
            spellCheck={false}
            value={tac}
            onChange={(event) => put(event.target.value)}
          />
        </div>
      )}
    </>
  );
}
