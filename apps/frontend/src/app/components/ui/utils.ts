import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * `tailwind-merge` that knows the design type sizes from `theme.css`
 * (`text-tag`, `text-control`, `text-nav`, `text-brand`, `text-report`).
 * Without this it reads them as colours and drops `text-control` when a
 * variant adds a text colour, so buttons rendered at 14px instead of 12px.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['tag', 'control', 'nav', 'brand', 'report'] }],
    },
  },
});

/**
 * Merge Tailwind class names with conflict resolution via `tailwind-merge`.
 *
 * @param inputs - Class values accepted by `clsx`.
 * @example
 * const _ = true;
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
