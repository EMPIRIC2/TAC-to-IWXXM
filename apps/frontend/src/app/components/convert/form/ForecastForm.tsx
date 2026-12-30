/**
 * Fields of a TAF: heading, timeline, base forecast and change groups.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { FORM_COPY, removeChangeLabel, timelineLabel } from '@/utils/convertFormCopy';
import { addGroup, dropGroup } from '@/utils/tacForm/actions';
import { changesOf, timelineOf, type TafChange } from '@/utils/tacForm/changes';
import { forecastLines } from '@/utils/tacForm/layout';
import type { TacField, TacForm } from '@/utils/tacForm/types';
import { fieldOf, pathOf } from '@/utils/tacForm/types';
import { Chevron } from '../../workpages/WorkIcons';
import { FieldLines } from './FormField';
import { groupStatus, type FormView } from './formView';
import { AddButtons } from './ObservationForm';

const HEADING = ['station', 'time', 'valid'];
const ADD_KINDS = ['BECMG', 'TEMPO', 'FM', 'PROB30'];

/** Bars of the change groups over the valid period. */
function Timeline({ form }: { form: TacForm }) {
  const timeline = timelineOf(form);
  if (!timeline) {
    return null;
  }
  const changes = changesOf(form);
  const words = timeline.bars.map(
    (bar) => `${bar.kind} ${(changes[bar.row] as TafChange).period}`,
  );
  return (
    <div className="tf-part">
      <div role="img" aria-label={timelineLabel(words)} data-testid="taf-timeline">
        <div className="tf-ticks">
          {timeline.ticks.map((tick, index) => (
            <span key={index}>{tick}</span>
          ))}
        </div>
        <div className="tf-bars">
          {timeline.bars.map((bar) => (
            <span
              key={bar.row}
              className={`tf-bar ${bar.isTemporary ? 'tf-bar--temporary' : ''}`}
              style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
              data-testid="taf-bar"
            >
              {bar.kind}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Coded groups of one part, without its kind and period. */
function codeOf(fields: TacField[]): string {
  const groups = fields.filter(
    ({ id }) => !['kind', 'period'].includes(pathOf(id).name),
  );
  return groups.map((field) => field.text).join(' ') || FORM_COPY.nothingEntered;
}

/** Fields of the base forecast. */
function baseFields(form: TacForm): TacField[] {
  return form.fields.filter(({ id }) => {
    const { row, name } = pathOf(id);
    return row === null && ['wind', 'vis', 'wx', 'cloud'].includes(name);
  });
}

/** Words of a period, else its code. */
function periodWords(view: FormView, change: TafChange): string {
  const field = fieldOf(view.control.form, `${change.row}.period`);
  if (!field) {
    return FORM_COPY.noPeriod;
  }
  const status = groupStatus(view, field);
  return status?.level === 'ok' ? status.text : field.text;
}

/** Button of one part, with its code and its time. */
function PartHead({
  view,
  change,
  fields,
}: {
  view: FormView;
  change: TafChange | null;
  fields: TacField[];
}) {
  const { control } = view;
  const row = change?.row ?? -1;
  const isOpen = control.row === row;
  const isWrong = fields.some((field) => groupStatus(view, field)?.level === 'error');
  return (
    <button
      type="button"
      className={`tf-row ${isWrong ? 'tf-row--error' : ''}`}
      aria-expanded={isOpen}
      onClick={() => control.setRow(isOpen ? null : row)}
      data-testid="taf-part"
    >
      <span className="tf-row__kind">
        {isWrong ? <span aria-hidden="true">✕ </span> : null}
        {change?.kind ?? FORM_COPY.baseForecast}
      </span>
      <span className="tf-row__code wp-mono">{codeOf(fields)}</span>
      <span className="tf-row__when">
        {change ? periodWords(view, change) : FORM_COPY.wholeForecast}
      </span>
      <Chevron />
    </button>
  );
}

/** One part of the forecast: a button, and its fields when it is open. */
function Part({ view, change }: { view: FormView; change: TafChange | null }) {
  const { control } = view;
  const row = change?.row ?? -1;
  const fields = change?.fields ?? baseFields(control.form);
  const { lines, adds } = forecastLines(control.form, control.state, row);
  return (
    <div>
      <PartHead view={view} change={change} fields={fields} />
      {control.row === row ? (
        <div className="tf-row__body">
          <FieldLines view={view} lines={lines} />
          <div className="tf-buttons">
            <AddButtons view={view} ids={adds} />
            {change ? (
              <button
                type="button"
                className="wp-btn wp-btn--ghost"
                onClick={() => control.act((state) => dropGroup(state, row))}
              >
                {removeChangeLabel(change.kind)}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Form of a TAF.
 * @example
 * // <ForecastForm view={view} />
 */
export function ForecastForm({ view }: { view: FormView }) {
  const { control } = view;
  return (
    <>
      <div className="tf-part">
        <FieldLines view={view} lines={[HEADING]} labels={{ time: FORM_COPY.issued }} />
      </div>
      <Timeline form={control.form} />
      <Part view={view} change={null} />
      {changesOf(control.form).map((change) => (
        <Part key={change.row} view={view} change={change} />
      ))}
      <div className="tf-part">
        <div className="tf-buttons">
          {ADD_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="wp-btn tf-add"
              onClick={() => control.act((state) => addGroup(state, kind))}
            >
              + {kind}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
