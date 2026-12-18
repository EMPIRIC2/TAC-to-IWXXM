/**
 * Time, converting and dissemination preferences as React state that
 * follows browser storage. [Corpus: fr FR-099]
 */

import { useEffect, useState } from 'react';

import {
  APP_PREFERENCES_EVENT,
  readAppPreferences,
  type AppPreferences,
} from '@/utils/appPreferences';

/**
 * Read the preferences and follow changes from this tab and other tabs.
 *
 * @returns Current preferences
 * @example
 * const _ = true;
 */
export function useAppPreferences(): AppPreferences {
  const [preferences, setPreferences] = useState(readAppPreferences);
  useEffect(() => {
    const onChange = () => setPreferences(readAppPreferences());
    window.addEventListener(APP_PREFERENCES_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(APP_PREFERENCES_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);
  return preferences;
}
