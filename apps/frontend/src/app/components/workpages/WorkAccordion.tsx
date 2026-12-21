/**
 * Accordion row from the design: a count tag, a label (or a kicker over an
 * answer), an optional hint, and a chevron. One section opens at a time;
 * the parent owns which.
 * [Corpus: ui-style §Accordion] [Corpus: fr FR-085]
 */
import type { ReactNode } from 'react';

import { Chevron } from './WorkIcons';

/**
 * Props for {@link WorkAccordion}.
 * @example
 * // <WorkAccordion {...props} />
 */
export interface WorkAccordionProps {
  id: string;
  open: boolean;
  onToggle: () => void;
  tag: ReactNode;
  /** Plain label (Convert) or the kicker over `answer` (Results, History). */
  label: string;
  answer?: ReactNode;
  hint?: string;
  /** Heading level of the row. */
  as?: 'h2' | 'h3';
  /** Rule above the row (Convert result panel). */
  ruled?: boolean;
  testId?: string;
  children?: ReactNode;
}

/**
 * Heading button that shows or hides its section.
 * @example
 * // <WorkAccordion id="notes" open onToggle={() => {}} tag="5" label="Notes" />
 */
export function WorkAccordion({
  id,
  open,
  onToggle,
  tag,
  label,
  answer,
  hint,
  as: Heading = 'h3',
  ruled = false,
  testId,
  children,
}: WorkAccordionProps) {
  const tall = answer !== undefined;
  const classes = [
    'wp-acc',
    ruled ? 'wp-acc--ruled' : '',
    tall ? 'wp-acc--tall' : '',
  ].join(' ');
  return (
    <>
      <Heading className="m-0 text-base font-medium">
        <button
          type="button"
          className={classes}
          aria-expanded={open}
          aria-controls={open ? `${id}-body` : undefined}
          onClick={onToggle}
          data-testid={testId}
        >
          {tag}
          {tall ? (
            <span className="wp-acc__label">
              <span className="wp-acc__kicker">{label}</span>
              <span className="wp-acc__answer">{answer}</span>
            </span>
          ) : (
            <span className="wp-acc__label">{label}</span>
          )}
          {hint ? <span className="wp-acc__hint">{hint}</span> : null}
          <Chevron />
        </button>
      </Heading>
      {open ? (
        <div id={`${id}-body`} className="wp-reveal">
          {children}
        </div>
      ) : null}
    </>
  );
}
