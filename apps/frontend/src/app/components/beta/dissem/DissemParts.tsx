/**
 * Small parts shared by the Dissemination page sections: step tag,
 * Passed/Failed tag, and status and error lines.
 * [Corpus: ui-style §Status marks]
 */

import type { ReactNode } from 'react';

import { DC } from '@/utils/disseminationPageCopy';
import type { StepMeta } from '@/utils/disseminationSteps';
import { BetaTag } from '../BetaPrimitives';

/**
 * Props for {@link StepTag}.
 * @example
 * const _ = true;
 */
export interface StepTagProps {
  /** Step number. */
  n: number;
  /** Step look. */
  meta: StepMeta;
}

/**
 * Number tag of a step, or ✓ when done; a passed step that still needs
 * something keeps its number and says To do to screen readers (the summary
 * line says what is missing).
 *
 * @param props.n - Step number
 * @param props.meta - Step look
 * @example
 * const _ = true;
 */
export function StepTag({ n, meta }: StepTagProps) {
  return (
    <BetaTag tone={meta.tone} testId={`dissem-step${n}-tag`}>
      {meta.done ? (
        <>
          <span aria-hidden="true">✓</span>
          <span className="bp-sr">{DC.done}</span>
        </>
      ) : (
        <>
          {String(n)}
          {meta.todo ? <span className="bp-sr"> {DC.toDo}</span> : null}
        </>
      )}
    </BetaTag>
  );
}

/**
 * Props for {@link ResultTag}.
 * @example
 * const _ = true;
 */
export interface ResultTagProps {
  /** Whether the report passed. */
  passed: boolean;
}

/**
 * ✓ Passed or ✕ Failed tag.
 *
 * @param props.passed - Whether the report passed
 * @example
 * const _ = true;
 */
export function ResultTag({ passed }: ResultTagProps) {
  return (
    <BetaTag tone={passed ? 'ok' : 'bad'}>
      <span aria-hidden="true">{passed ? '✓' : '✕'}</span>
      {passed ? DC.passed : DC.failed}
    </BetaTag>
  );
}

/**
 * Props for {@link MessageLine}.
 * @example
 * const _ = true;
 */
export interface MessageLineProps {
  /** Error (role alert) or status (role status). */
  kind: 'error' | 'status';
  /** Test id. */
  testId: string;
  /** Text. */
  children: ReactNode;
}

/**
 * Line that announces an error or a confirmation.
 *
 * @param props.kind - Error or status
 * @param props.testId - Test id
 * @param props.children - Text
 * @example
 * const _ = true;
 */
export function MessageLine({ kind, testId, children }: MessageLineProps) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={kind === 'error' ? 'bp-err' : 'bp-small bp-fg-ok'}
      style={{ margin: 0 }}
      data-testid={testId}
    >
      {children}
    </p>
  );
}
