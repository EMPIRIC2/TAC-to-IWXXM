/**
 * One section open at a time on the settings and reference pages.
 * [Corpus: ui-style §Settings and reference pages]
 */

import { useCallback, useState } from 'react';

/**
 * One open id at a time: opening another closes the first; opening the open
 * one closes it.
 *
 * @param initial - Id open at first, or null
 * @returns Open id, a toggle, and a setter
 * @example
 * const _ = true;
 */
export function useSingleOpen<T extends string>(
  initial: T | null = null,
): [T | null, (id: T) => void, (id: T | null) => void] {
  const [open, setOpen] = useState<T | null>(initial);
  const toggle = useCallback(
    (id: T) => setOpen((current) => (current === id ? null : id)),
    [],
  );
  return [open, toggle, setOpen];
}
