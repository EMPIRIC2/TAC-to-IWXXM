/**
 * Style helper of the Live feed parts.
 * [Corpus: ui-style §Page frame]
 */

/**
 * A design px length that follows the text-size preference.
 *
 * @param n - Design px
 * @returns CSS length
 * @example
 * const _ = true;
 */
export function px(n: number): string {
  return `calc(${n} * var(--px))`;
}
