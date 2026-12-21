/**
 * Escape handling for the drawers. Radix misses the first Escape after a
 * drawer reopens (its layer is not yet the top one), so the drawer closes
 * itself when Radix did not handle the key.
 * [Corpus: ui-style §Drawers]
 */
import type { KeyboardEvent } from 'react';

/**
 * Key handler that closes on an Escape nobody handled yet.
 * @param onClose - Close the drawer
 * @example
 * // <div onKeyDown={closeOnEscape(() => setOpen(false))} />
 */
export function closeOnEscape(onClose: () => void) {
  return (
    event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'preventDefault'>,
  ) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      onClose();
    }
  };
}
