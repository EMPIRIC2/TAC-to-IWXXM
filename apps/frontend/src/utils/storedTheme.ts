/**
 * Guard the stored theme before the theme provider reads it: the provider
 * adds the value as a class, and a value with a space throws and blanks the
 * app. [Corpus: ui-style §Themes and display preferences]
 */

import { THEME_OPTIONS } from './displayPreferences';

/**
 * Remove a stored theme that is not one of the theme ids.
 *
 * @returns True when a bad value was removed
 * @example
 * const _ = true;
 */
export function dropUnknownStoredTheme(): boolean {
  try {
    const stored = localStorage.getItem('theme');
    if (stored === null || THEME_OPTIONS.some((option) => option.id === stored)) {
      return false;
    }
    localStorage.removeItem('theme');
    return true;
  } catch {
    return false;
  }
}
