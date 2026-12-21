/**
 * The five steps of a report: Decode, TAC syntax, Convert, IWXXM XSD and
 * IWXXM Schematron. Each step has a mark and a word, never colour alone.
 * [Corpus: fr FR-085 FR-086] [Corpus: tech-spec TR-U05]
 */
import type { ReactNode } from 'react';

import type { StepState, WorkReport } from '@/models/workReport';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkTip } from './WorkTip';

/** Mark and word of each step state. */
const STEP_LOOK: Record<StepState, { mark: string; word: string; tone: string }> = {
  done: { mark: '✓', word: WORK_COPY.stepDone, tone: 'done' },
  passed: { mark: '✓', word: WORK_COPY.stepPassed, tone: 'done' },
  working: { mark: '◐', word: WORK_COPY.stepWorking, tone: 'active' },
  todo: { mark: '○', word: WORK_COPY.stepNotRun, tone: 'todo' },
  failed: { mark: '✕', word: WORK_COPY.stepFailed, tone: 'failed' },
  skipped: { mark: '–', word: WORK_COPY.stepSkipped, tone: 'todo' },
};

/**
 * One step row.
 * @example
 * const step = { id: 'xsd', label: 'XML schema', state: 'passed' };
 */
export interface WorkStep {
  id: string;
  label: ReactNode;
  state: StepState;
}

/**
 * Step list.
 * @param props.steps - Steps in order
 * @param props.testId - Test id of the list
 * @example
 * // <WorkStepList steps={[]} />
 */
export function WorkStepList({
  steps,
  testId,
  className,
}: {
  steps: WorkStep[];
  testId?: string;
  className?: string;
}) {
  return (
    <ol className={`wp-steps ${className ?? ''}`} data-testid={testId}>
      {steps.map((step) => {
        const look = STEP_LOOK[step.state];
        return (
          <li
            key={step.id}
            className={`wp-step--${look.tone}`}
            data-step={step.id}
            data-state={step.state}
          >
            <span aria-hidden="true" className="wp-step-mark">
              {look.mark}{' '}
            </span>
            {step.label} · {look.word}
          </li>
        );
      })}
    </ol>
  );
}

/** IWXXM XSD label with its tip. */
const XSD_LABEL = (
  <>
    {WORK_COPY.iwxxm} <WorkTip term={WORK_COPY.stepXsd} tip={WORK_COPY.xsdTip} />
  </>
);

/** IWXXM Schematron label with its tip. */
const SCHEMATRON_LABEL = (
  <>
    {WORK_COPY.iwxxm}{' '}
    <WorkTip term={WORK_COPY.stepSchematron} tip={WORK_COPY.schematronTip} />
  </>
);

/** The five steps of a report. */
function reportSteps(
  report: Pick<WorkReport, 'outcome' | 'validation'>,
  validating: boolean,
): WorkStep[] {
  const failed = report.outcome === 'failed';
  const later = (state: StepState): StepState => (validating ? 'working' : state);
  return [
    { id: 'decode', label: WORK_COPY.stepDecode, state: 'done' },
    { id: 'syntax', label: WORK_COPY.stepSyntax, state: failed ? 'failed' : 'passed' },
    { id: 'convert', label: WORK_COPY.stepConvert, state: failed ? 'todo' : 'passed' },
    {
      id: 'xsd',
      label: XSD_LABEL,
      state: failed ? 'todo' : later(report.validation.xsd),
    },
    {
      id: 'schematron',
      label: SCHEMATRON_LABEL,
      state: failed ? 'todo' : later(report.validation.schematron),
    },
  ];
}

/**
 * The five steps of a report as a list.
 * @param props.report - Report
 * @param props.validating - Validate is running
 * @param props.testId - Test id of the list
 * @param props.className - Extra class
 * @example
 * // <ReportSteps report={report} validating={false} />
 */
export function ReportSteps({
  report,
  validating,
  testId,
  className,
}: {
  report: Pick<WorkReport, 'outcome' | 'validation'>;
  validating: boolean;
  testId?: string;
  className?: string;
}) {
  return (
    <WorkStepList
      steps={reportSteps(report, validating)}
      testId={testId}
      className={className}
    />
  );
}
