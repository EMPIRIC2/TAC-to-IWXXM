/**
 * State of each question of Guided: its value, its mark, and whether it still
 * needs an answer.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { CONVERT_EXAMPLES } from '@/utils/convertExamples';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { choicesOf } from '@/utils/tacForm/choices';
import { parseTac } from '@/utils/tacForm/parse';
import type { FieldStatus } from '@/utils/tacForm/status';
import { guidedSections, type GuidedStep } from '@/utils/tacForm/steps';
import { fieldOf, isLabelType } from '@/utils/tacForm/types';
import { isMissing } from '@/utils/tacForm/units';
import { examplesOf, groupStatus, listStatus, type FormView } from '../form/formView';

/** Place after the last question. */
export const REVIEW = 'review';

/**
 * One question with its answer.
 * @example
 * // const { value, isOpen }: StepState = section.steps[0];
 */
export interface StepState extends GuidedStep {
  value: string;
  status: FieldStatus | null;
  /** Whether the report still needs this answer. */
  isOpen: boolean;
}

/**
 * Section of questions with their answers.
 * @example
 * // const section: SectionState = { title: 'Heading', steps: [] };
 */
export interface SectionState {
  title: string;
  steps: StepState[];
}

/** Words or mark of a question. */
function statusOf(view: FormView, id: string): FieldStatus | null {
  const { form, state } = view.control;
  const field = fieldOf(form, id);
  if (!field) {
    return null;
  }
  const choices = choicesOf(state.type, id);
  return choices ? listStatus(view, field, choices) : groupStatus(view, field);
}

/**
 * Questions of the report with their answers and marks.
 * @example
 * // sectionsOf(view)[0]?.steps.filter((step) => step.isOpen);
 */
export function sectionsOf(view: FormView): SectionState[] {
  const { form, state, focus } = view.control;
  // The field in use stays a question, also when it is empty and not opened yet.
  const open = focus === null ? state.open : [...state.open, focus];
  return guidedSections({ ...state, open }).map((section) => ({
    title: section.title,
    steps: section.steps.map((step) => {
      const value = (fieldOf(form, step.id)?.text ?? '').replace(/\s+/g, ' ');
      const status = statusOf(view, step.id);
      const isOpen = value === '' ? !step.isOptional : status?.level === 'error';
      return { ...step, value, status, isOpen };
    }),
  }));
}

/**
 * Mark of a question in the list.
 * @param step - Question
 * @param isCurrent - Whether it is asked now
 * @param wasAsked - Whether the operator has passed it
 * @example
 * // markOf(step, false, true); // '✓'
 */
export function markOf(step: StepState, isCurrent: boolean, wasAsked: boolean): string {
  if (isCurrent) {
    return '→';
  }
  if (step.value !== '') {
    return step.isOpen ? '✕' : '✓';
  }
  if (!wasAsked) {
    return '';
  }
  return step.isOptional ? '–' : '○';
}

/**
 * Words below the name of a question in the list.
 * @example
 * // noteOf(step, false); // 'Wind from 100° at 12 kt'
 */
export function noteOf(step: StepState, wasAsked: boolean): string {
  if (step.value !== '') {
    return step.isOpen ? GUIDED_COPY.needsFixing : step.status?.text || step.value;
  }
  if (!wasAsked) {
    return '';
  }
  return step.isOptional ? GUIDED_COPY.none : GUIDED_COPY.missing;
}

/**
 * Example answers of a question without a list. The lines of an advisory have no short
 * examples, so they use the line of the example report.
 * @example
 * // answersOf(view, 'wind')[0]; // '10012KT'
 */
export function answersOf(view: FormView, step: StepState): readonly string[] {
  const { type } = view.control.state;
  if (isMissing(step.value) || choicesOf(type, step.id)) {
    return [];
  }
  if (!isLabelType(type)) {
    return examplesOf(view, step.id);
  }
  const example = CONVERT_EXAMPLES[type];
  const text = example && fieldOf(parseTac(type, example), step.id)?.text;
  return text ? [text.replace(/\s+/g, ' ')] : [];
}
