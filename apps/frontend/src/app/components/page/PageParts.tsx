/**
 * Parts shared by the redesigned settings and reference pages: page heading,
 * panel with an accordion head, chevron, and the dotted-underline tooltip.
 * Classes live in `styles/settings-pages.css`.
 * [Corpus: ui-style §Page frame] [Corpus: tech-spec TR-U03 TR-U05]
 */

import { useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { tipPosition } from '@/utils/tipPosition';

/**
 * Down chevron, 16px, turned by CSS when its button is expanded.
 * @example
 * const _ = true;
 */
export function Chevron({ size = 16 }: { size?: number }) {
  return (
    <svg
      className="pg-chev"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/**
 * Props for {@link PageHead}.
 * @example
 * const _ = true;
 */
export interface PageHeadProps {
  /** Id of the h1, for `aria-labelledby` on the page. */
  titleId: string;
  /** Page heading. */
  title: string;
  /** One line below the heading. */
  sub?: ReactNode;
  /** Breadcrumb above the heading. */
  crumb?: ReactNode;
  /** Controls on the right of the heading row. */
  children?: ReactNode;
}

/**
 * Heading row: breadcrumb, h1, one line, and controls on the right.
 *
 * @param props - See {@link PageHeadProps}
 * @example
 * const _ = true;
 */
export function PageHead({ titleId, title, sub, crumb, children }: PageHeadProps) {
  return (
    <div className="pg-head">
      <div>
        {crumb ? <p className="pg-crumb">{crumb}</p> : null}
        <h1 id={titleId} className="pg-h1">
          {title}
        </h1>
        {sub ? <p className="pg-sub">{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

/**
 * Props for {@link AccordionPanel}.
 * @example
 * const _ = true;
 */
export interface AccordionPanelProps {
  /** Small label above the answer line. */
  label: string;
  /** Answer line: the current state in words. */
  answer: ReactNode;
  /** Whether the body shows. */
  open: boolean;
  /** Open or close. */
  onToggle: () => void;
  /** Body below the head. */
  children: ReactNode;
  /** Test id on the section. */
  testId?: string;
  /** Shown before the text, such as a count tag or an icon. */
  lead?: ReactNode;
  /** Extra class on the head button (for example `pg-plink`). */
  headClass?: string;
  /** Left edge class when closed, such as `pg-edge--error`. */
  edgeStyle?: string;
}

/**
 * Panel with a 4px left edge and a full-width head button that opens the
 * body. The edge is the primary colour while open.
 *
 * @param props - See {@link AccordionPanelProps}
 * @example
 * const _ = true;
 */
export function AccordionPanel(props: AccordionPanelProps) {
  const bodyId = useId();
  return (
    <section
      className={`pg-panel pg-edge ${props.edgeStyle ?? ''}`}
      data-open={props.open ? 'true' : 'false'}
      data-testid={props.testId}
    >
      <h2 className="pg-h2">
        <button
          type="button"
          className={`pg-acc ${props.headClass ?? ''}`}
          aria-expanded={props.open}
          aria-controls={props.open ? bodyId : undefined}
          onClick={props.onToggle}
        >
          {props.lead}
          <span className="pg-acc-text">
            <span className="pg-acc-label">{props.label}</span>
            <span className="pg-acc-answer">{props.answer}</span>
          </span>
          <Chevron />
        </button>
      </h2>
      {props.open ? (
        <div id={bodyId} className="pg-reveal">
          {props.children}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Props for {@link Tip}.
 * @example
 * const _ = true;
 */
export interface TipProps {
  /** Text the trigger shows. */
  children: ReactNode;
  /** Explanation in the bubble; also read by screen readers. */
  tip: string;
  /** Test id on the trigger. */
  testId?: string;
}

/**
 * Dotted-underline term that explains itself on hover, focus or tap.
 * The text is also in the accessible name, so screen readers hear it.
 *
 * @param props - See {@link TipProps}
 * @example
 * const _ = true;
 */
export function Tip({ children, tip, testId }: TipProps) {
  const [box, setBox] = useState<ReturnType<typeof tipPosition> | null>(null);
  const show = (event: { currentTarget: HTMLElement }) =>
    setBox(tipPosition(event.currentTarget.getBoundingClientRect(), window.innerWidth));
  const hide = () => setBox(null);
  return (
    <>
      <button
        type="button"
        className="pg-tip"
        data-testid={testId}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            hide();
          }
        }}
      >
        {children}
        <span className="sr-only"> ({tip})</span>
      </button>
      {box
        ? createPortal(
            <span
              className="pg-tipb"
              aria-hidden="true"
              data-testid={testId ? `${testId}-bubble` : undefined}
              style={{ left: box.left, top: box.top, maxWidth: box.width }}
            >
              {tip}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * Status line under a form.
 * @example
 * const _ = true;
 */
export type FormStatus = { tone: 'ok' | 'error'; text: string } | null;

/**
 * Status line.
 * @example
 * const _ = true;
 */
export function StatusLine({ status, testId }: { status: FormStatus; testId: string }) {
  if (!status) {
    return null;
  }
  return (
    <p
      className="pg-status"
      data-tone={status.tone}
      role={status.tone === 'error' ? 'alert' : 'status'}
      data-testid={testId}
    >
      {status.text}
    </p>
  );
}
