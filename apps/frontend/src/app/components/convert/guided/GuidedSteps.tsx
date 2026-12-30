/**
 * List of the questions of Guided, with a mark for each.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { useState } from 'react';

import { doneOf, GUIDED_COPY, stepOfAll } from '@/utils/convertGuidedCopy';
import {
  REVIEW,
  markOf,
  noteOf,
  type SectionState,
  type StepState,
} from './guidedView';

/**
 * Props for {@link GuidedSteps}.
 * @example
 * // <GuidedSteps sections={sections} current="wind" asked={new Set()} onGo={go} />
 */
export interface GuidedStepsProps {
  sections: SectionState[];
  /** Question that is asked, or `review`. */
  current: string;
  /** Questions that the operator has passed. */
  asked: ReadonlySet<string>;
  onGo: (id: string) => void;
}

/** One question in the list. */
function Step({
  step,
  isCurrent,
  wasAsked,
  onGo,
}: {
  step: StepState;
  isCurrent: boolean;
  wasAsked: boolean;
  onGo: (id: string) => void;
}) {
  const mark = markOf(step, isCurrent, wasAsked);
  const isAlert = mark === '✕' || mark === '○';
  return (
    <button
      type="button"
      className="tq-step"
      aria-current={isCurrent ? 'step' : undefined}
      onClick={() => onGo(step.id)}
    >
      <span
        aria-hidden="true"
        className={isAlert ? 'tq-mark tq-mark--alert' : 'tq-mark'}
      >
        {mark}
      </span>
      <span className="tq-step__text">
        <span className="tq-step__name">{step.name}</span>
        <span className="tq-step__note">{noteOf(step, wasAsked)}</span>
      </span>
    </button>
  );
}

/** Mark of a whole section. */
function sectionMark(steps: StepState[]): string {
  if (steps.some((step) => step.isOpen && step.value !== '')) {
    return '✕';
  }
  return steps.some((step) => step.isOpen) ? '' : '✓';
}

/** Section with its questions; only the one in use is open. */
function Section({
  section,
  ...props
}: Omit<GuidedStepsProps, 'sections'> & { section: SectionState }) {
  const { title, steps } = section;
  const isUsed = steps.some((step) => step.id === props.current);
  const mark = sectionMark(steps);
  const isShown = title === '' || (isUsed && steps.length > 1);
  const done = steps.filter((step) => !step.isOpen).length;
  return (
    <>
      {title === '' ? null : (
        <button
          type="button"
          className="tq-step tq-step--head"
          aria-expanded={isUsed}
          onClick={() => props.onGo((steps[0] as StepState).id)}
        >
          <span
            aria-hidden="true"
            className={mark === '✕' ? 'tq-mark tq-mark--alert' : 'tq-mark'}
          >
            {mark}
          </span>
          <span className="tq-step__name">{title}</span>
          <span className="tq-step__count">{doneOf(done, steps.length)}</span>
        </button>
      )}
      {isShown
        ? steps.map((step) => (
            <Step
              key={step.id}
              step={step}
              isCurrent={step.id === props.current}
              wasAsked={props.asked.has(step.id) || props.current === REVIEW}
              onGo={props.onGo}
            />
          ))
        : null}
    </>
  );
}

/**
 * All questions and Review. On a narrow page the list opens from a bar.
 * @example
 * // <GuidedSteps sections={sections} current="review" asked={asked} onGo={go} />
 */
export function GuidedSteps({ sections, ...props }: GuidedStepsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const steps = sections.flatMap((section) => section.steps);
  const place = steps.findIndex((step) => step.id === props.current);
  const go = (id: string) => {
    setIsOpen(false);
    props.onGo(id);
  };
  return (
    <div className="tq-side">
      <button
        type="button"
        className="tq-toggle"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>
          {place < 0 ? GUIDED_COPY.review : stepOfAll(place + 1, steps.length)}
        </span>
        <span className="tq-toggle__all">{GUIDED_COPY.allSteps}</span>
      </button>
      <div
        role="group"
        aria-label={GUIDED_COPY.steps}
        className={isOpen ? 'tq-list tq-list--open' : 'tq-list'}
      >
        {sections.map((section, index) => (
          <Section key={index} section={section} {...props} onGo={go} />
        ))}
        <button
          type="button"
          className="tq-step tq-step--head"
          aria-current={place < 0 ? 'step' : undefined}
          onClick={() => go(REVIEW)}
        >
          <span aria-hidden="true" className="tq-mark">
            {place < 0 ? '→' : ''}
          </span>
          <span className="tq-step__name">{GUIDED_COPY.review}</span>
        </button>
      </div>
    </div>
  );
}
