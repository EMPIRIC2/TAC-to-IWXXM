/**
 * Term with a dotted underline that shows a short explanation on hover,
 * focus or tap. The explanation is also in the accessible name, so screen
 * readers get it without the tooltip.
 * [Corpus: ui-style §Tooltips]
 */

import { useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { tipPosition, type BetaTipPosition } from './betaTipPosition';

/**
 * Props for {@link BetaTip}.
 * @example
 * const _ = true;
 */
export interface BetaTipProps {
  /** Explanation. */
  tip: string;
  /** Term. */
  children: ReactNode;
  /** Extra class names on the term. */
  className?: string;
}

/**
 * Term with a tooltip.
 *
 * @param props.tip - Explanation
 * @param props.children - Term
 * @param props.className - Extra class names
 * @example
 * const _ = true;
 */
export function BetaTip({ tip, children, className }: BetaTipProps) {
  const [pos, setPos] = useState<BetaTipPosition | null>(null);
  const show = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    setPos(tipPosition(event.currentTarget.getBoundingClientRect(), window.innerWidth));
  };
  const hide = () => setPos(null);
  return (
    <>
      <span
        className={`bp-tip${className ? ` ${className}` : ''}`}
        tabIndex={0}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
      >
        {children}
        <span className="bp-sr"> ({tip})</span>
      </span>
      {pos
        ? createPortal(
            <div
              className="bp-tipb"
              aria-hidden="true"
              data-testid="beta-tip"
              style={{ left: pos.x, top: pos.y, maxWidth: pos.w }}
            >
              {tip}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
