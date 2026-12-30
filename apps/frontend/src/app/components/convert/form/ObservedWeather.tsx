/**
 * Observed space weather in parts: time, strength, areas, and the rest.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { useDraft } from '@/hooks/useDraft';
import { inputId } from '@/hooks/useTacForm';
import { HAZARD_COPY } from '@/utils/convertHazardCopy';
import { typeValue } from '@/utils/tacForm/actions';
import { STRENGTH_CHOICES } from '@/utils/tacForm/choices';
import {
  AREA_BANDS,
  AREA_SIDES,
  readObserved,
  writeObserved,
  type ObservedWeather as Parts,
} from '@/utils/tacForm/spaceWeather';
import { fieldOf } from '@/utils/tacForm/types';
import { ChoiceField } from '../../workpages/ChoiceField';
import { Field, FieldWords } from './FormField';
import { fieldClass, groupStatus, type FormView } from './formView';

const LINE = 'OBS SWX';
const AREAS: readonly string[] = [...AREA_BANDS, ...AREA_SIDES];

/** Text field for one part of the line. */
function PartInput({
  view,
  name,
  help,
  parts,
  part,
}: {
  view: FormView;
  name: string;
  help: string;
  parts: Parts;
  part: 'time' | 'more';
}) {
  const { control } = view;
  const id = inputId(`${LINE}-${part}`);
  const read = (text: string) => ({
    ...parts,
    [part]: text.replace(/\s+/g, ' ').trim(),
  });
  const draft = useDraft(
    parts[part],
    (text) => readObserved(writeObserved(read(text)))[part],
    (text) => control.act((state) => typeValue(state, LINE, writeObserved(read(text)))),
  );
  return (
    <div className="tf-field">
      <label className="wp-lbl" htmlFor={id}>
        {name} {help ? <span className="tf-hint">{help}</span> : null}
      </label>
      <input
        id={id}
        data-tac-field
        className="wp-in wp-mono tf-input"
        autoComplete="off"
        spellCheck={false}
        value={draft.text}
        onChange={(event) => draft.onText(event.target.value.toUpperCase())}
        onFocus={() => control.onFocus(LINE)}
      />
    </div>
  );
}

/**
 * Fields of the line `OBS SWX`. A line with two strengths stays one field.
 * @example
 * // <ObservedWeather view={view} />
 */
export function ObservedWeather({ view }: { view: FormView }) {
  const { control } = view;
  const field = fieldOf(control.form, LINE);
  const value = (field?.text ?? '').replace(/\s+/g, ' ');
  const parts = readObserved(value);
  if (writeObserved(parts) !== value.trim()) {
    return (
      <div className="tf-line">
        <Field view={view} id={LINE} label={LINE} />
      </div>
    );
  }
  const status = field ? groupStatus(view, field) : null;
  const put = (change: Partial<Parts>) =>
    control.act((state) =>
      typeValue(state, LINE, writeObserved({ ...parts, ...change })),
    );
  const toggle = (area: string) =>
    put({
      areas: parts.areas.includes(area)
        ? parts.areas.filter((one) => one !== area)
        : [...parts.areas, area],
    });
  const strengthId = inputId(`${LINE}-strength`);
  return (
    <div className={`tf-observed ${fieldClass(status?.level, false)}`}>
      <div className="tf-line">
        <PartInput
          view={view}
          name={HAZARD_COPY.observedTime}
          help=""
          parts={parts}
          part="time"
        />
        <div className="tf-field">
          <label className="wp-lbl" htmlFor={strengthId}>
            {HAZARD_COPY.strength}
          </label>
          <ChoiceField
            id={strengthId}
            label={HAZARD_COPY.strength}
            value={parts.strength}
            choices={STRENGTH_CHOICES}
            describedBy={`${inputId(LINE)}-words`}
            onFocus={() => control.onFocus(LINE)}
            onCommit={(strength) => put({ strength })}
          />
        </div>
        <div className="tf-wide">
          <PartInput
            view={view}
            name={HAZARD_COPY.otherArea}
            help={HAZARD_COPY.otherAreaHelp}
            parts={parts}
            part="more"
          />
        </div>
      </div>
      <div role="group" aria-label={HAZARD_COPY.areas} className="tf-areas">
        <span className="wp-lbl">
          {HAZARD_COPY.areas} <span className="tf-hint">{HAZARD_COPY.areasHelp}</span>
        </span>
        <span className="tf-areas__list">
          {AREAS.map((area) => (
            <button
              key={area}
              type="button"
              className="wp-seg"
              aria-pressed={parts.areas.includes(area)}
              onClick={() => toggle(area)}
            >
              {area}
            </button>
          ))}
        </span>
      </div>
      <FieldWords id={`${inputId(LINE)}-words`} status={status} was="" />
    </div>
  );
}
