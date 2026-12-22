/**
 * Fields of the Station health incident form: station, metric, title, what
 * happened and corrective action, with inline errors.
 * [Corpus: ui-style §Forms] [Corpus: fr FR-090..FR-097]
 */

import { isolateText } from '@/utils/stationHealthPageNormalize';
import type { HealthMetricId } from '@/utils/stationHealthOverviewApi';
import { SH_METRIC_NAMES } from '@/utils/stationHealthPageCopy';
import { SH_INCIDENT } from '@/utils/stationHealthPageCopyForms';
import {
  TEXT_MAX,
  TITLE_MAX,
  type FormErrors,
  type IncidentDraft,
} from '@/utils/stationHealthPageForms';
import { ALL_METRICS } from '@/utils/stationHealthPageModel';

/**
 * Props for {@link IncidentText}.
 * @example
 * const _ = true;
 */
export interface IncidentTextProps {
  /** Field key and id suffix. */
  field: 'title' | 'detail' | 'action';
  /** Label. */
  label: string;
  /** Value. */
  value: string;
  /** Change the value. */
  onChange: (value: string) => void;
  /** Error, if any. */
  error?: string;
  /** Hint under the field. */
  hint?: string;
  /** Use a text area. */
  multiline?: boolean;
}

/**
 * Text field or text area with a label and an inline error.
 *
 * @param props - See {@link IncidentTextProps}
 * @example
 * const _ = true;
 */
export function IncidentText({
  field,
  label,
  value,
  onChange,
  error,
  hint,
  multiline = false,
}: IncidentTextProps) {
  const id = `health-inc-${field}`;
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  const common = {
    id,
    className: 'bp-in',
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': described || undefined,
    'data-testid': id,
  };
  return (
    <div>
      <label className="bp-lbl" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea
          {...common}
          rows={4}
          maxLength={TEXT_MAX + 1}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          {...common}
          maxLength={TITLE_MAX + 1}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint ? (
        <span id={`${id}-hint`} className="bp-hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className="bp-err" data-testid={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Props for {@link IncidentWhere}.
 * @example
 * const _ = true;
 */
export interface IncidentWhereProps {
  /** Form values. */
  draft: IncidentDraft;
  /** Change the values. */
  onChange: (draft: IncidentDraft) => void;
  /** Station choices. */
  stations: readonly { icao: string; name: string }[];
  /** Errors to show. */
  errors: FormErrors;
}

/**
 * Station and metric selects of a new incident.
 *
 * @param props - See {@link IncidentWhereProps}
 * @example
 * const _ = true;
 */
export function IncidentWhere({
  draft,
  onChange,
  stations,
  errors,
}: IncidentWhereProps) {
  return (
    <>
      <div>
        <label className="bp-lbl" htmlFor="health-inc-station">
          {SH_INCIDENT.station}
        </label>
        <select
          id="health-inc-station"
          className="bp-in"
          value={draft.icao}
          onChange={(e) => onChange({ ...draft, icao: e.target.value })}
          aria-invalid={errors.icao ? true : undefined}
          data-testid="health-inc-station"
        >
          <option value="">{SH_INCIDENT.chooseStation}</option>
          {stations.map((s) => (
            <option key={s.icao} value={s.icao}>
              {`${s.icao} ${isolateText(s.name)}`}
            </option>
          ))}
        </select>
        {errors.icao ? (
          <span className="bp-err" data-testid="health-inc-station-error">
            {errors.icao}
          </span>
        ) : null}
      </div>
      <div>
        <label className="bp-lbl" htmlFor="health-inc-metric">
          {SH_INCIDENT.metric}
        </label>
        <select
          id="health-inc-metric"
          className="bp-in"
          value={draft.metric}
          onChange={(e) =>
            onChange({ ...draft, metric: e.target.value as HealthMetricId | '' })
          }
          aria-invalid={errors.metric ? true : undefined}
          data-testid="health-inc-metric"
        >
          <option value="">{SH_INCIDENT.chooseMetric}</option>
          {ALL_METRICS.map((m) => (
            <option key={m} value={m}>
              {SH_METRIC_NAMES[m]}
            </option>
          ))}
        </select>
        {errors.metric ? (
          <span className="bp-err" data-testid="health-inc-metric-error">
            {errors.metric}
          </span>
        ) : null}
      </div>
    </>
  );
}
