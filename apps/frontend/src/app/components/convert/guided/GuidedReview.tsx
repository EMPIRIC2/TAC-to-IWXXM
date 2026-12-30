/**
 * Last page of Guided: what the report still needs, and what can be added.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { MARK_WORDS } from '@/utils/convertFormCopy';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { addStepLabel, fieldInfo } from '@/utils/convertHazardCopy';
import {
  addGroup,
  openField,
  toggleMark,
  type FormState,
} from '@/utils/tacForm/actions';
import { openStep } from '@/utils/tacForm/hazardActions';
import { hoursOf, LABEL_SECTIONS, shownLabels } from '@/utils/tacForm/labels';
import { hazardLines, observationLines } from '@/utils/tacForm/layout';
import { fieldOf, isHazardType, isLabelType, pathOf } from '@/utils/tacForm/types';
import type { FormView } from '../form/formView';
import type { SectionState } from './guidedView';

type Action = (state: FormState) => FormState;

const KINDS = ['BECMG', 'TEMPO', 'FM', 'PROB30'];

/** What can be added to the report: a label and what it does. */
function additionsOf(view: FormView): [string, Action][] {
  const { form, state } = view.control;
  const { type } = state;
  if (isLabelType(type)) {
    return LABEL_SECTIONS[type].flatMap((section) => {
      const { hiddenHours, optional } = shownLabels(section, form, state.open);
      const next = hiddenHours.slice(0, 1).map((hours): [string, Action] => {
        const label = section.labels.find((one) => hoursOf(one) === hours) as string;
        return [addStepLabel(hours), (now) => openStep(now, label)];
      });
      const more = optional.map((label): [string, Action] => [
        `+ ${fieldInfo(label).label}`,
        (now) => openStep(now, label),
      ]);
      return [...next, ...more];
    });
  }
  if (type === 'TAF') {
    return KINDS.map((kind) => [`+ ${kind}`, (now) => addGroup(now, kind)]);
  }
  const { adds } = isHazardType(type)
    ? hazardLines(form, state)
    : observationLines(form, state);
  return adds.map((id) => [
    `+ ${fieldInfo(pathOf(id).name).label}`,
    (now) => openField(now, id),
  ]);
}

/** Marks of an observation: corrected, automatic, missing. */
function Marks({ view }: { view: FormView }) {
  const { control } = view;
  const marks = Object.entries(MARK_WORDS) as [keyof typeof MARK_WORDS, string][];
  return (
    <div role="group" aria-label={GUIDED_COPY.markAs} className="tq-chips">
      <span className="tq-chips__title">{GUIDED_COPY.markAs}</span>
      {marks.map(([word, words]) => (
        <button
          key={word}
          type="button"
          className="tf-chip"
          aria-pressed={Boolean(fieldOf(control.form, word))}
          onClick={() => control.act((state) => toggleMark(state, word))}
        >
          <span className="wp-mono">{word}</span> {words}
        </button>
      ))}
    </div>
  );
}

/**
 * Review of the report.
 * @example
 * // <GuidedReview view={view} sections={sections} onGo={go} onAdd={add} />
 */
export function GuidedReview({
  view,
  sections,
  onGo,
  onAdd,
}: {
  view: FormView;
  sections: SectionState[];
  onGo: (id: string) => void;
  onAdd: (action: Action) => void;
}) {
  const { type } = view.control.state;
  const open = sections.flatMap(({ title, steps }) =>
    steps
      .filter((step) => step.isOpen)
      .map((step) => ({
        id: step.id,
        name: type === 'TAF' ? `${title}: ${step.name}` : step.name,
      })),
  );
  const additions = additionsOf(view);
  const isReady = open.length === 0;
  return (
    <>
      <h3 id="guided-question" tabIndex={-1} className="tq-title">
        {isReady ? GUIDED_COPY.ready : GUIDED_COPY.notFinished}
      </h3>
      {isReady ? (
        <p className="tq-help">{GUIDED_COPY.checkFirst}</p>
      ) : (
        <div role="group" aria-label={GUIDED_COPY.stillNeeded} className="tq-chips">
          <span className="tq-chips__title">{GUIDED_COPY.stillNeeded}</span>
          {open.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className="tf-chip tf-chip--strong"
              onClick={() => onGo(id)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {additions.length === 0 ? null : (
        <div role="group" aria-label={GUIDED_COPY.add} className="tq-chips">
          <span className="tq-chips__title">
            {type === 'TAF' ? GUIDED_COPY.addChange : GUIDED_COPY.add}
          </span>
          {additions.map(([label, action]) => (
            <button
              key={label}
              type="button"
              className="tf-chip"
              onClick={() => onAdd(action)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {type === 'METAR' || type === 'SPECI' ? <Marks view={view} /> : null}
    </>
  );
}
