import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * `tailwind-merge` that knows the design's font-size names (`text-tag`,
 * `text-control`, `text-nav`, `text-brand`, `text-report` from `theme.css`).
 * Without this it reads them as colours and drops `text-control` when a
 * colour class such as `text-primary` follows, so buttons lost their 12px
 * size. [Corpus: ui-style §Buttons]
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
