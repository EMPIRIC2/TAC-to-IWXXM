/**
 * Term with a dotted underline that explains itself on hover, focus or
 * tap. Screen readers read the explanation inline, as the design writes it.
 * [Corpus: ui-style §Tips]
 */
import { useState, type FocusEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

import { tipPosition, type TipBox } from './tipPosition';

/**
 * Props for {@link WorkTip}.
 * @example
 * // <WorkTip {...props} />
 */
export interface WorkTipProps {
  term: string;
  tip: string;
}

/**
 * Term with its explanation.
 * @param props.term - Word shown
 * @param props.tip - Explanation
 * @example
 * // <WorkTip term="XSD" tip="XML schema check." />
 */
export function WorkTip({ term, tip }: WorkTipProps) {
  const [box, setBox] = useState<TipBox | null>(null);
  const show = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    setBox(tipPosition(event.currentTarget.getBoundingClientRect(), window.innerWidth));
  };
  const hide = () => setBox(null);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- focus shows the same tip; the click is for touch
    <span
      className="wp-tip"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users must reach the tip
      tabIndex={0}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={show}
    >
      {term}
      <span className="wp-sr"> ({tip})</span>
      {box
        ? createPortal(
            <span
              className="wp-tipb"
              aria-hidden="true"
              data-testid="work-tip"
              style={{ left: box.x, top: box.y, maxWidth: box.w }}
            >
              {tip}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
