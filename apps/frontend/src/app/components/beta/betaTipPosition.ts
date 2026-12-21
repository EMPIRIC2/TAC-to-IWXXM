/**
 * Where a Beta page tooltip sits on screen.
 * [Corpus: ui-style §Tooltips]
 */

/**
 * Where the tooltip sits, in viewport px.
 * @example
 * const _ = true;
 */
export interface BetaTipPosition {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Largest width. */
  w: number;
}

/**
 * Place a tooltip under an element and keep it inside the window.
 *
 * @param rect - Bounds of the element
 * @param viewportWidth - Window width
 * @returns Left, top and largest width
 * @example
 * const _ = true;
 */
export function tipPosition(
  rect: Pick<DOMRect, 'left' | 'bottom'>,
  viewportWidth: number,
): BetaTipPosition {
  const w = Math.min(280, viewportWidth - 16);
  const x = Math.round(Math.max(8, Math.min(rect.left, viewportWidth - w - 8)));
  return { x, y: Math.round(rect.bottom + 6), w };
}
