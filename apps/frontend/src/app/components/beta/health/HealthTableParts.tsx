/**
 * Station health table parts: a metric cell with its status mark, and a
 * sortable header button with the design tooltip.
 * [Corpus: ui-style §Tables] [Corpus: ui-style §Tooltips]
 */

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';

import type { HealthCell } from '@/utils/stationHealthPageCells';
import { tipPosition, type BetaTipPosition } from '../betaTipPosition';
import { SORT_HIT_STYLE } from './healthDom';

/**
 * Props for {@link HealthTd}.
 * @example
 * const _ = true;
 */
export interface HealthTdProps {
  /** Cell. */
  cell: HealthCell;
  /** Right-align as a number. */
  numeric: boolean;
  /** Test id. */
  testId?: string;
}

/**
 * One table cell: mark (hidden from screen readers) and text.
 *
 * @param props - See {@link HealthTdProps}
 * @example
 * const _ = true;
 */
export function HealthTd({ cell, numeric, testId }: HealthTdProps) {
  const tone = cell.tone === 'ink' ? '' : `bp-fg-${cell.tone}`;
  return (
    <td
      className={`${numeric ? 'bp-n' : ''} ${tone}`.trim() || undefined}
      style={cell.tone === 'ink' ? undefined : { fontWeight: 600 }}
      data-testid={testId}
    >
      {cell.mark ? <span aria-hidden="true">{cell.mark} </span> : null}
      <bdi>{cell.text}</bdi>
    </td>
  );
}

/**
 * Props for {@link SortButton}.
 * @example
 * const _ = true;
 */
export interface SortButtonProps {
  /** Label. */
  label: string;
  /** ` ▲`, ` ▼` or empty. */
  arrow: string;
  /** Tooltip, if any. */
  tip?: string;
  /** Sort by this column. */
  onSort: () => void;
  /** Test id. */
  testId: string;
}

/**
 * Header button that sorts, with a tooltip on hover and focus.
 *
 * @param props - See {@link SortButtonProps}
 * @example
 * const _ = true;
 */
export function SortButton({ label, arrow, tip, onSort, testId }: SortButtonProps) {
  const [pos, setPos] = useState<BetaTipPosition | null>(null);
  const tipId = useId();
  const show = (el: HTMLElement) => {
    setPos(tip ? tipPosition(el.getBoundingClientRect(), window.innerWidth) : null);
  };
  const hide = () => setPos(null);
  return (
    <>
      <button
        type="button"
        className="bp-sortb"
        style={SORT_HIT_STYLE}
        onClick={onSort}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={hide}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={hide}
        aria-describedby={tip ? tipId : undefined}
        data-testid={testId}
      >
        {label}
        <span aria-hidden="true">{arrow}</span>
      </button>
      {tip ? (
        <span id={tipId} className="bp-sr">
          {tip}
        </span>
      ) : null}
      {pos
        ? createPortal(
            <div
              className="bp-tipb"
              aria-hidden="true"
              data-testid="health-tip"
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
