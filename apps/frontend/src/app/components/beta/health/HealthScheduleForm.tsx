/**
 * Fields of the Station health schedule form: station, METAR interval,
 * operating hours and TAF type, with inline errors.
 * [Corpus: ui-style §Forms] [Corpus: fr FR-090..FR-097]
 */

import { isolateText } from '@/utils/stationHealthPageNormalize';
import type { ReactNode } from 'react';

import { SH_SCHEDULE } from '@/utils/stationHealthPageCopyForms';
import type { FormErrors, ScheduleDraft } from '@/utils/stationHealthPageForms';

/**
 * Station choice of the form.
 * @example
 * const _ = true;
 */
export interface ScheduleStationOption {
  /** ICAO id. */
  icao: string;
  /** Aerodrome name. */
  name: string;
  /** Whether a schedule is saved. */
  saved: boolean;
}

/**
 * Props for {@link HealthScheduleForm}.
 * @example
 * const _ = true;
 */
export interface HealthScheduleFormProps {
  /** Form values. */
  draft: ScheduleDraft;
  /** Change the values. */
  onChange: (draft: ScheduleDraft) => void;
  /** Pick a station (loads its saved schedule). */
  onStation: (icao: string) => void;
  /** Station choices. */
  stations: readonly ScheduleStationOption[];
  /** Errors to show. */
  errors: FormErrors;
}

/**
 * Inline error under a field.
 *
 * @param props.id - Element id
 * @param props.text - Error, if any
 * @example
 * const _ = true;
 */
function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <span id={id} className="bp-err" data-testid={id}>
      {text}
    </span>
  ) : null;
}

/**
 * Radio group of two or more choices.
 *
 * @param props.legend - Legend
 * @param props.name - Input name
 * @param props.value - Chosen value
 * @param props.options - Values and labels
 * @param props.onPick - Pick a value
 * @param props.children - Content after the radios
 * @example
 * const _ = true;
 */
function Radios<T extends string>(props: {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onPick: (value: T) => void;
  children?: ReactNode;
}) {
  return (
    <fieldset className="bp-fieldset">
      <legend className="bp-lbl">{props.legend}</legend>
      <div className="bp-actions" style={{ gap: 'calc(20 * var(--px))' }}>
        {props.options.map((o) => (
          <label className="bp-check" key={o.value}>
            <input
              type="radio"
              name={props.name}
              checked={props.value === o.value}
              onChange={() => props.onPick(o.value)}
              data-testid={`${props.name}-${o.value}`}
            />
            {o.label}
          </label>
        ))}
      </div>
      {props.children}
    </fieldset>
  );
}

/**
 * Schedule form fields.
 *
 * @param props - See {@link HealthScheduleFormProps}
 * @example
 * const _ = true;
 */
export function HealthScheduleForm({
  draft,
  onChange,
  onStation,
  stations,
  errors,
}: HealthScheduleFormProps) {
  const set = (patch: Partial<ScheduleDraft>) => onChange({ ...draft, ...patch });
  const option = (s: ScheduleStationOption) => (
    <option key={s.icao} value={s.icao}>
      {`${s.icao} ${isolateText(s.name)}`}
    </option>
  );
  return (
    <>
      <div>
        <label className="bp-lbl" htmlFor="health-sched-station">
          {SH_SCHEDULE.station}
        </label>
        <select
          id="health-sched-station"
          className="bp-in"
          value={draft.icao}
          onChange={(e) => onStation(e.target.value)}
          aria-invalid={errors.icao ? true : undefined}
          aria-describedby={errors.icao ? 'health-sched-station-error' : undefined}
          data-testid="health-sched-station"
        >
          <option value="">{SH_SCHEDULE.chooseStation}</option>
          <optgroup label={SH_SCHEDULE.noScheduleGroup}>
            {stations.filter((s) => !s.saved).map(option)}
          </optgroup>
          <optgroup label={SH_SCHEDULE.scheduledGroup}>
            {stations.filter((s) => s.saved).map(option)}
          </optgroup>
        </select>
        <FieldError id="health-sched-station-error" text={errors.icao} />
      </div>
      <Radios
        legend={SH_SCHEDULE.metarEvery}
        name="health-sched-interval"
        value={draft.interval}
        options={[
          { value: '30', label: SH_SCHEDULE.min30 },
          { value: '60', label: SH_SCHEDULE.min60 },
        ]}
        onPick={(interval) => set({ interval })}
      />
      <Radios
        legend={SH_SCHEDULE.operating}
        name="health-sched-operating"
        value={draft.operating}
        options={[
          { value: 'F', label: SH_SCHEDULE.fullTime },
          { value: 'P', label: SH_SCHEDULE.partTime },
        ]}
        onPick={(operating) => set({ operating })}
      >
        {draft.operating === 'P' ? (
          <div
            className="bp-grid"
            style={{ alignItems: 'start' }}
            data-testid="health-sched-hours"
          >
            <div>
              <label className="bp-lbl" htmlFor="health-sched-from">
                {SH_SCHEDULE.fromHour}
              </label>
              <input
                id="health-sched-from"
                className="bp-in"
                inputMode="numeric"
                value={draft.from}
                onChange={(e) => set({ from: e.target.value })}
                aria-invalid={errors.from ? true : undefined}
                aria-describedby="health-sched-hint"
                data-testid="health-sched-from"
              />
              <FieldError id="health-sched-from-error" text={errors.from} />
            </div>
            <div>
              <label className="bp-lbl" htmlFor="health-sched-to">
                {SH_SCHEDULE.toHour}
              </label>
              <input
                id="health-sched-to"
                className="bp-in"
                inputMode="numeric"
                value={draft.to}
                onChange={(e) => set({ to: e.target.value })}
                aria-invalid={errors.to ? true : undefined}
                aria-describedby="health-sched-hint"
                data-testid="health-sched-to"
              />
              <FieldError id="health-sched-to-error" text={errors.to} />
            </div>
            <span
              id="health-sched-hint"
              className="bp-hint"
              style={{ gridColumn: '1 / -1' }}
            >
              {SH_SCHEDULE.hoursHint}
            </span>
          </div>
        ) : null}
      </Radios>
      <div>
        <label className="bp-lbl" htmlFor="health-sched-taf">
          {SH_SCHEDULE.tafType}
        </label>
        <select
          id="health-sched-taf"
          className="bp-in"
          value={draft.taf}
          onChange={(e) => set({ taf: e.target.value as ScheduleDraft['taf'] })}
          data-testid="health-sched-taf"
        >
          <option value="">{SH_SCHEDULE.noTaf}</option>
          <option value="9">{SH_SCHEDULE.taf9}</option>
          <option value="24">{SH_SCHEDULE.taf24}</option>
          <option value="30">{SH_SCHEDULE.taf30}</option>
        </select>
      </div>
    </>
  );
}
