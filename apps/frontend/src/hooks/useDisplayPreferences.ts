/**
 * Display preferences as React state that follows browser storage.
 * [Corpus: ui-style §Themes and display preferences]
 */

import { useEffect, useState } from 'react';

import {
  DISPLAY_PREFERENCES_EVENT,
  readDisplayPreferences,
  writeDisplayPreferences,
  type DisplayPreferences,
} from '@/utils/displayPreferences';

/**
 * Read display preferences and follow changes from this tab and other tabs.
 *
 * @returns Current preferences and a function that changes some fields
 * @example
 * const _ = true;
 */
export function useDisplayPreferences(): [
  DisplayPreferences,
  (patch: Partial<DisplayPreferences>) => DisplayPreferences,
] {
  const [preferences, setPreferences] = useState(readDisplayPreferences);

  useEffect(() => {
    const onChange = (event: Event) =>
      setPreferences(
        event instanceof CustomEvent
          ? (event.detail as DisplayPreferences)
          : readDisplayPreferences(),
      );
    window.addEventListener(DISPLAY_PREFERENCES_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(DISPLAY_PREFERENCES_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  return [preferences, writeDisplayPreferences];
}
