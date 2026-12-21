/**
 * Where a tip box sits under its term, inside the window.
 * [Corpus: ui-style §Tips]
 */

/**
 * Where the tip box sits.
 * @example
 * const box = { x: 12, y: 40, w: 280 };
 */
export interface TipBox {
  x: number;
  y: number;
  w: number;
}

/**
 * Tip box position under a term, kept inside the window.
 * @param rect - Term box
 * @param viewport - Window width
 * @example
 * // tipPosition({ left: 0, bottom: 10 }, 400);
 */
export function tipPosition(
  rect: Pick<DOMRect, 'left' | 'bottom'>,
  viewport: number,
): TipBox {
  const w = Math.min(280, viewport - 16);
  const x = Math.round(Math.max(8, Math.min(rect.left, viewport - w - 8)));
  return { x, y: Math.round(rect.bottom + 6), w };
}
