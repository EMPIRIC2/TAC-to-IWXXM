/**
 * Where the tooltip bubble goes: below its trigger, inside the window.
 * [Corpus: ui-style §Settings and reference pages]
 */

/** Width of the tooltip bubble at most, in px. */
const TIP_MAX_WIDTH = 280;

/**
 * Place the bubble below the trigger, inside the window.
 *
 * @param rect - Trigger box
 * @param viewportWidth - Window width
 * @returns Left, top and max width in px
 * @example
 * const _ = true;
 */
export function tipPosition(
  rect: Pick<DOMRect, 'left' | 'bottom'>,
  viewportWidth: number,
): { left: number; top: number; width: number } {
  const width = Math.min(TIP_MAX_WIDTH, viewportWidth - 16);
  const left = Math.round(Math.max(8, Math.min(rect.left, viewportWidth - width - 8)));
  return { left, top: Math.round(rect.bottom + 6), width };
}
