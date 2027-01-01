/**
 * Report form: the report being built, its fields or its questions, and the
 * groups that have no field. It reads the report text and writes one group back.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109 FR-111]
 */
import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

import { useFieldChecks } from '@/hooks/useFieldChecks';
import { useTacForm, type TacFormControl } from '@/hooks/useTacForm';
import { FORM_COPY } from '@/utils/convertFormCopy';
import { detectReportType } from '@/utils/tacForm/detect';
import type { FormReportType } from '@/utils/tacForm/types';
import { fieldOf, isHazardType, isLabelType } from '@/utils/tacForm/types';
import { GuidedForm } from '../guided/GuidedForm';
import { ForecastForm } from './ForecastForm';
import { FormStrip } from './FormStrip';
import type { FormView } from './formView';
import { HazardForm } from './HazardForm';
import { LabelForm } from './LabelForm';
import { ObservationForm } from './ObservationForm';

/** Whether an event comes from a field of the form. */
function isField(target: EventTarget): target is HTMLInputElement {
  return target instanceof HTMLInputElement && 'tacField' in target.dataset;
}

/** Move to the next field, or to the next part of a TAF. */
function nextField(
  form: Element,
  control: TacFormControl,
  input: HTMLInputElement,
): void {
  const inputs = Array.from(
    form.querySelectorAll<HTMLInputElement>('[data-tac-field]'),
  );
  const next = inputs[inputs.indexOf(input) + 1];
  if (next) {
    next.focus();
  } else if (control.state.type === 'TAF') {
    const row = control.row === null ? null : control.row + 1;
    const first = row === null ? 'wind' : `${row}.period`;
    if (row === null || fieldOf(control.form, `${row}.kind`)) {
      control.go(first);
    }
  }
}

/**
 * Props for {@link ReportForm}.
 * @example
 * // <ReportForm type="METAR" tac={tac} onChange={setTac} onPasteReport={load} />
 */
export interface ReportFormProps {
  type: FormReportType;
  tac: string;
  onChange: (tac: string) => void;
  /** Gets a whole report that was pasted in a field. */
  onPasteReport: (text: string) => void;
  /** Bearer token of the signed-in operator. */
  accessToken?: string;
  /** Ask one field at a time. */
  isGuided?: boolean;
  /** Field to start at. */
  startAt?: string | null;
}

/** Fields of the report type. */
function TypeForm({ type, view }: { type: FormReportType; view: FormView }) {
  if (isHazardType(type)) {
    return <HazardForm view={view} />;
  }
  if (isLabelType(type)) {
    return <LabelForm view={view} />;
  }
  return type === 'TAF' ? (
    <ForecastForm view={view} />
  ) : (
    <ObservationForm view={view} />
  );
}

/**
 * Form of a report of any type.
 * @example
 * // <ReportForm type="TAF" tac="" onChange={setTac} onPasteReport={load} />
 */
export function ReportForm({
  type,
  tac,
  onChange,
  onPasteReport,
  accessToken,
  isGuided = false,
  startAt = null,
}: ReportFormProps) {
  const root = useRef<HTMLDivElement>(null);
  const control = useTacForm(root, type, tac, onChange, startAt);
  const checks = useFieldChecks(type, tac, accessToken);
  const view = { control, checks };
  const { other } = control.form;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && isField(event.target)) {
      event.preventDefault();
      nextField(event.currentTarget, control, event.target);
    }
  };
  const onPaste = (event: ClipboardEvent) => {
    const text = event.clipboardData.getData('text');
    if (isField(event.target) && detectReportType(text)) {
      event.preventDefault();
      onPasteReport(text);
    }
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keys and paste from the fields inside bubble up here
    <div ref={root} onKeyDown={onKeyDown} onPaste={onPaste} data-testid="report-form">
      {isGuided ? (
        <GuidedForm view={view} />
      ) : (
        <>
          <FormStrip view={view} />
          <TypeForm type={type} view={view} />
        </>
      )}
      {other.length > 0 ? (
        <div className="tf-part tf-other" data-testid="form-no-field">
          <p>
            <strong>
              {FORM_COPY.noField}{' '}
              <span className="wp-mono">
                {other.map((group) => group.text).join(' ')}
              </span>
            </strong>
          </p>
          <p>{FORM_COPY.keptAsTyped}</p>
        </div>
      ) : null}
    </div>
  );
}
