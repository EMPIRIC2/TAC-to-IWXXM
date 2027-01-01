/**
 * Guided: the fields of the form as one question at a time, then Review. It
 * writes the same report text as Text and Form.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { useEffect, useState, type KeyboardEvent } from 'react';

import { inputId } from '@/hooks/useTacForm';
import { FORM_COPY, MORE_LABELS, removeChangeLabel } from '@/utils/convertFormCopy';
import { GUIDED_COPY, stepPlace, tacLine } from '@/utils/convertGuidedCopy';
import {
  dropField,
  dropGroup,
  leaveField,
  openField,
  typeValue,
  type FormState,
} from '@/utils/tacForm/actions';
import { dropKind, nextBox } from '@/utils/tacForm/layout';
import { isLabelType, pathOf, repeated } from '@/utils/tacForm/types';
import { isMissing } from '@/utils/tacForm/units';
import { CheckProblem, Groups, UndoBar } from '../form/FormStripParts';
import { infoOf, type FormView } from '../form/formView';
import { GuidedAnswer } from './GuidedAnswer';
import { GuidedReview } from './GuidedReview';
import { GuidedSteps } from './GuidedSteps';
import {
  answersOf,
  REVIEW,
  sectionsOf,
  type SectionState,
  type StepState,
} from './guidedView';

/** Longest example on a button. */
const EXAMPLE_LENGTH = 42;

/** What the button beside Next does with a question that has no answer. */
interface Alternative {
  label: string;
  /** Change of the report, or null to only go on. */
  action: ((state: FormState) => FormState) | null;
  /** Whether the same question stays, with the group after the removed one. */
  isStaying?: boolean;
}

/** Button beside Next, or null when the question has a good answer. */
function alternativeOf(view: FormView, step: StepState): Alternative | null {
  const { form, state } = view.control;
  const { id, value } = step;
  const { row, name, index } = pathOf(id);
  if (name === 'kind') {
    return {
      label: removeChangeLabel(value),
      action: (now) => dropGroup(now, row as number),
      isStaying: true,
    };
  }
  const count = repeated(form, id.replace(/#\d+$/, '')).length;
  if (count > 1) {
    return {
      label: GUIDED_COPY.remove,
      action: (now) => dropField(now, id),
      isStaying: (index as number) < count - 1,
    };
  }
  if (dropKind(state.type, form, id) === 'missing') {
    const isDone = isMissing(value);
    return {
      label: FORM_COPY.notAvailable,
      action: isDone ? null : (now) => dropField(now, id),
    };
  }
  if (step.isOptional) {
    return {
      label: row === null ? GUIDED_COPY.none : GUIDED_COPY.noChange,
      action: (now) => leaveField(typeValue(now, id, ''), id),
    };
  }
  return step.isOpen ? { label: GUIDED_COPY.skip, action: null } : null;
}

/** Line below the name of the question. */
function helpOf(view: FormView, step: StepState): string {
  const { row, name } = pathOf(step.id);
  if (name === 'kind') {
    return GUIDED_COPY.kindHelp;
  }
  if (name === 'area') {
    return GUIDED_COPY.areaHelp;
  }
  if (isLabelType(view.control.state.type)) {
    return tacLine(step.id);
  }
  const { help } = infoOf(step.id);
  const text = help.charAt(0).toUpperCase() + help.slice(1);
  return step.isOptional && row === null ? `${text}. ${GUIDED_COPY.optional}` : text;
}

/** Example answers, and a button for one more group. */
function Chips({ view, step }: { view: FormView; step: StepState }) {
  const { control } = view;
  const more = nextBox(control.form, step.id);
  const { name } = pathOf(step.id);
  return (
    <div className="tq-chips">
      {answersOf(view, step).map((example) => (
        <button
          key={example}
          type="button"
          className="tf-chip wp-mono"
          onClick={() => {
            control.act((state) => typeValue(state, step.id, example));
            control.go(step.id);
          }}
        >
          {example.length > EXAMPLE_LENGTH
            ? `${example.slice(0, EXAMPLE_LENGTH)}…`
            : example}
        </button>
      ))}
      {more ? (
        <button
          type="button"
          className="tf-chip tf-chip--strong"
          onClick={() => control.act((state) => openField(state, more))}
        >
          + {MORE_LABELS[name]}
        </button>
      ) : null}
    </div>
  );
}

/** Name of the question with its place, help, answer and examples. */
function Question({
  view,
  section,
  step,
}: {
  view: FormView;
  section: SectionState;
  step: StepState;
}) {
  const place = section.steps.indexOf(step) + 1;
  return (
    <>
      <p className="tq-place">
        {stepPlace(section.title, place, section.steps.length)}
      </p>
      <h3 id="guided-question" tabIndex={-1} className="tq-title">
        {step.name}
      </h3>
      <p className="tq-help">{helpOf(view, step)}</p>
      <GuidedAnswer view={view} step={step} />
      <Chips view={view} step={step} />
    </>
  );
}

/** Question to show: the field in use, else the first without an answer. */
function currentOf(
  steps: StepState[],
  focus: string | null,
  isReview: boolean,
): StepState | undefined {
  if (isReview) {
    return undefined;
  }
  return steps.find((step) => step.id === focus) ?? steps.find((step) => step.isOpen);
}

/** Focus goes to the title when a question has no single input. */
function useTitleFocus(id: string, moves: number): void {
  useEffect(() => {
    if (moves > 0 && !document.getElementById(inputId(id))) {
      document.getElementById('guided-question')?.focus();
    }
    // Only a move of the operator takes the focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves]);
}

/** Whether a question has a good answer. */
function canLeave(step: StepState | undefined): boolean {
  return step !== undefined && step.value !== '' && !step.isOpen;
}

/** Next, and the other way to go on. */
function Onward(props: {
  view: FormView;
  step: StepState;
  canGoOn: boolean;
  onNext: () => void;
  onLeave: (alternative: Alternative) => void;
}) {
  const alternative = alternativeOf(props.view, props.step);
  return (
    <>
      <button
        type="button"
        className="wp-btn wp-btn--primary"
        disabled={!props.canGoOn}
        onClick={props.onNext}
      >
        {GUIDED_COPY.next}
      </button>
      {alternative ? (
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          onClick={() => props.onLeave(alternative)}
        >
          {alternative.label}
        </button>
      ) : null}
    </>
  );
}

/**
 * Guided entry of a report.
 * @example
 * // <GuidedForm view={view} />
 */
export function GuidedForm({ view }: { view: FormView }) {
  const { control } = view;
  const [isReview, setIsReview] = useState(false);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const sections = sectionsOf(view);
  const steps = sections.flatMap((section) => section.steps);
  const step = currentOf(steps, control.focus, isReview);
  const current = step?.id ?? REVIEW;
  const place = step ? steps.indexOf(step) : steps.length;
  const canGoOn = canLeave(step);
  useTitleFocus(current, moves);

  const goTo = (id: string) => {
    setAsked(new Set([...asked, current]));
    setIsReview(id === REVIEW);
    setMoves(moves + 1);
    if (id !== REVIEW) {
      control.go(id);
    }
  };
  const after = steps[place + 1]?.id ?? REVIEW;
  const next = () => {
    if (canGoOn) {
      control.act((state) => leaveField(state, current));
      goTo(after);
    }
  };
  const leave = ({ action, isStaying }: Alternative) => {
    if (action) {
      control.act(action);
    }
    goTo(isStaying ? current : after);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const isAnswer =
      event.target instanceof HTMLElement && 'tacField' in event.target.dataset;
    if (event.key === 'Enter' && isAnswer) {
      event.preventDefault();
      event.stopPropagation();
      next();
    }
  };
  return (
    <div className="tq-grid" data-testid="guided-form">
      <GuidedSteps sections={sections} current={current} asked={asked} onGo={goTo} />
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Enter in a field inside goes to the next question */}
      <div className="tq-question" onKeyDown={onKeyDown}>
        {step ? (
          <Question
            view={view}
            step={step}
            section={sections.find((one) => one.steps.includes(step)) as SectionState}
          />
        ) : (
          <GuidedReview
            view={view}
            sections={sections}
            onGo={goTo}
            onAdd={(action) => {
              setIsReview(false);
              control.act(action);
            }}
          />
        )}
        <div className="tq-buttons">
          <button
            type="button"
            className="wp-btn"
            disabled={place === 0}
            onClick={() => goTo((steps[place - 1] as StepState).id)}
          >
            {GUIDED_COPY.back}
          </button>
          {step ? (
            <Onward
              view={view}
              step={step}
              canGoOn={canGoOn}
              onNext={next}
              onLeave={leave}
            />
          ) : null}
          <UndoBar view={view} />
        </div>
        <CheckProblem view={view} />
        {isLabelType(control.state.type) ? null : (
          <div className="tq-so-far">
            <p className="wp-lbl">{GUIDED_COPY.soFar}</p>
            <Groups view={{ ...view, control: { ...control, go: goTo } }} />
          </div>
        )}
      </div>
    </div>
  );
}
