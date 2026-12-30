/**
 * Answer of one question: a large input, a list of values, corners with the
 * map, or the parts of observed space weather.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { useState } from 'react';

import { inputId } from '@/hooks/useTacForm';
import { FORM_COPY } from '@/utils/convertFormCopy';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { leaveField, typeValue } from '@/utils/tacForm/actions';
import { choicesOf, writeChoice } from '@/utils/tacForm/choices';
import { layersOf } from '@/utils/tacForm/layers';
import { pathOf } from '@/utils/tacForm/types';
import { hasUnit } from '@/utils/tacForm/units';
import type { Choice } from '../../workpages/ChoiceField';
import { Units } from '../form/FormStripParts';
import { sampleOf, wasOf, type FormView } from '../form/formView';
import { Corners } from '../form/HazardForm';
import { MapSection } from '../form/MapSection';
import { ObservedWeather } from '../form/ObservedWeather';
import type { StepState } from './guidedView';

const MARKS = { error: '✕ ', warning: '! ', ok: '' } as const;
const LONG = /VA CLD|DETAILS|^RMK$|^rmk$/;
/** Longest value in the largest letters. */
const SHORT_VALUE = 26;

/** Words or mark of the answer. */
function AnswerStatus({ view, step }: { view: FormView; step: StepState }) {
  const level = step.status?.level ?? 'ok';
  const was = wasOf(view, step.id);
  return (
    <p
      role="status"
      id={`${inputId(step.id)}-words`}
      className={`tq-status tf-words--${level}`}
      data-level={level}
    >
      <span aria-hidden="true">{MARKS[level]}</span>
      {[step.status?.text, was].filter(Boolean).join(' ')}
    </p>
  );
}

/** Large input, or a text box for a long line. */
function TextAnswer({ view, step }: { view: FormView; step: StepState }) {
  const { control } = view;
  const { id, value } = step;
  const { name } = pathOf(id);
  const shared = {
    id: inputId(id),
    value,
    spellCheck: false,
    'aria-labelledby': 'guided-question',
    'aria-describedby': `${inputId(id)}-words`,
    'aria-invalid': step.status?.level === 'error',
    placeholder: sampleOf(view, id),
    onChange: (event: { target: { value: string } }) => {
      const text = event.target.value;
      control.act((state) => typeValue(state, id, text));
    },
    onFocus: () => control.onFocus(id),
    onBlur: () => control.act((state) => leaveField(state, id)),
  };
  const size = value.length > SHORT_VALUE ? 'tq-input--long' : '';
  return (
    <div className="tq-row">
      {LONG.test(name) ? (
        <textarea
          {...shared}
          data-tac-field
          className="tq-input tq-input--box wp-mono"
        />
      ) : (
        <input
          {...shared}
          data-tac-field
          autoComplete="off"
          className={`tq-input wp-mono ${size}`}
        />
      )}
      {hasUnit(name) ? <Units view={view} id={id} name={name} /> : null}
    </div>
  );
}

/** Buttons with the listed values, and a field for another value. */
function ListAnswer({
  view,
  step,
  choices,
}: {
  view: FormView;
  step: StepState;
  choices: readonly Choice[];
}) {
  const { control } = view;
  const { id, value } = step;
  const isListed = choices.some((choice) => choice.code === value);
  const [typed, setTyped] = useState<string | null>(null);
  const pick = (next: string) => {
    setTyped(null);
    control.act((state) => writeChoice(state, id, next));
  };
  const other = typed ?? (isListed ? '' : value);
  const commit = () => {
    const clean = other.trim().toUpperCase().replace(/\s+/g, ' ');
    if (typed !== null && clean !== '') {
      pick(clean);
    }
  };
  // The first button gets the focus when no value is chosen.
  const first = isListed ? value : choices[0]?.code;
  return (
    <>
      <div role="group" aria-labelledby="guided-question" className="tq-options">
        {choices.map(({ code, words }) => (
          <button
            key={code}
            id={code === first ? inputId(id) : undefined}
            type="button"
            className="tq-option"
            aria-pressed={code === value}
            onClick={() => pick(code)}
          >
            <span>{words}</span>
            <span className="wp-mono tq-option__code">{code}</span>
          </button>
        ))}
      </div>
      <label className="tq-other">
        <span className="wp-lbl">{GUIDED_COPY.otherValue}</span>
        <input
          className="wp-in wp-mono tf-input"
          autoComplete="off"
          spellCheck={false}
          title={FORM_COPY.notListed}
          value={other}
          onChange={(event) => setTyped(event.target.value.toUpperCase())}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
        />
      </label>
    </>
  );
}

/** Map with the answer, when the answer has a place. */
function AnswerMap({ view, id }: { view: FormView; id: string }) {
  const { type } = view.control.state;
  const isOnMap = layersOf(type, view.control.form).some((layer) => layer.id === id);
  return isOnMap ? (
    <div className="tq-map">
      <MapSection view={view} />
    </div>
  ) : null;
}

/**
 * Answer of a question.
 * @example
 * // <GuidedAnswer view={view} step={step} />
 */
export function GuidedAnswer({ view, step }: { view: FormView; step: StepState }) {
  const { id } = step;
  if (id === 'area') {
    return (
      <div className="tq-map">
        <MapSection view={view} />
        <Corners view={view} />
      </div>
    );
  }
  if (id === 'OBS SWX') {
    return <ObservedWeather view={view} />;
  }
  const choices = choicesOf(view.control.state.type, id);
  return (
    <>
      {choices ? (
        <ListAnswer key={id} view={view} step={step} choices={choices} />
      ) : (
        <TextAnswer key={id} view={view} step={step} />
      )}
      <AnswerStatus view={view} step={step} />
      <AnswerMap view={view} id={id} />
    </>
  );
}
