/**
 * Time and converting preferences.
 *
 * Kept in browser storage. The glossary choice is also written to
 * `metar_converter_preferences`, which the glossary tips read.
 * [Corpus: fr FR-099] [Corpus: tech-spec TR-10]
 */

import { isGlossaryHoverEnabled } from './glossaryHoverPrefs';

/** Browser storage key. */
export const APP_PREFERENCES_STORAGE_KEY = 'tac-to-iwxxm.app-preferences';

/** Older key that the glossary tips read. */
export const CONVERTER_PREFERENCES_STORAGE_KEY = 'metar_converter_preferences';

/** Window event sent after these preferences change in this tab. */
export const APP_PREFERENCES_EVENT = 'tac-app-preferences';

/**
 * Preferences kept here.
 * @example
 * const _ = true;
 */
export interface AppPreferences {
  /** Show local time next to UTC. */
  showLocalTime: boolean;
  /** Write the remarks of a METAR or SPECI in the file as a comment. */
  keepRemarks: boolean;
  /** Glossary tips on hover over terms. */
  glossaryTips: boolean;
}

/**
 * Defaults: local time, remarks and glossary tips on.
 * @example
 * const _ = true;
 */
export function defaultAppPreferences(): AppPreferences {
  return {
    showLocalTime: true,
    keepRemarks: true,
    glossaryTips: true,
  };
}

/**
 * Return value when boolean, else the fallback.
 */
function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Normalize a stored value; a bad field gives its default.
 *
 * @param input - Parsed storage value
 * @returns Complete preferences
 * @example
 * const _ = true;
 */
export function normalizeAppPreferences(input: unknown): AppPreferences {
  const d = defaultAppPreferences();
  const raw =
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>)
      : {};
  return {
    showLocalTime: flag(raw.showLocalTime, d.showLocalTime),
    keepRemarks: flag(raw.keepRemarks, d.keepRemarks),
    glossaryTips: flag(raw.glossaryTips, d.glossaryTips),
  };
}

/**
 * Parse JSON from storage; null on any failure.
 */
function readJson(key: string): unknown {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Read the preferences.
 *
 * @returns Stored preferences, or the defaults
 * @example
 * const _ = true;
 */
export function readAppPreferences(): AppPreferences {
  const stored = readJson(APP_PREFERENCES_STORAGE_KEY);
  // The glossary choice that older pages stored elsewhere is the starting value.
  return normalizeAppPreferences({
    glossaryTips: isGlossaryHoverEnabled(),
    ...(typeof stored === 'object' && stored !== null ? stored : {}),
  });
}

/**
 * Store the preferences, copy the glossary choice to its older key, and tell
 * this tab.
 *
 * @param next - Preferences to store
 * @returns What was stored
 * @example
 * const _ = true;
 */
export function writeAppPreferences(next: AppPreferences): AppPreferences {
  const value = normalizeAppPreferences(next);
  try {
    localStorage.setItem(APP_PREFERENCES_STORAGE_KEY, JSON.stringify(value));
    const prior = readJson(CONVERTER_PREFERENCES_STORAGE_KEY);
    const base = typeof prior === 'object' && prior !== null ? prior : {};
    localStorage.setItem(
      CONVERTER_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ ...base, glossaryHoverEnabled: value.glossaryTips }),
    );
  } catch {
    // Storage blocked: the change applies in this tab only.
  }
  window.dispatchEvent(new Event('metar-glossary-prefs-changed'));
  window.dispatchEvent(new CustomEvent(APP_PREFERENCES_EVENT, { detail: value }));
  return value;
}

/**
 * Two-digit hours and minutes.
 */
function hhmm(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Time as `18:02 UTC`, with `(14:02 local)` when that preference is on and
 * local time differs from UTC.
 *
 * @param date - Time to show
 * @param showLocal - Show local time beside UTC
 * @returns Time text
 * @example
 * const _ = true;
 */
export function formatUtcTime(date: Date, showLocal: boolean): string {
  const utc = `${hhmm(date.getUTCHours(), date.getUTCMinutes())} UTC`;
  if (!showLocal || date.getTimezoneOffset() === 0) {
    return utc;
  }
  return `${utc} (${hhmm(date.getHours(), date.getMinutes())} local)`;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Date and time as `18 Dec 2026, 14:59 UTC`, with local time when on.
 *
 * @param date - Time to show
 * @param showLocal - Show local time beside UTC
 * @returns Date and time text
 * @example
 * const _ = true;
 */
export function formatUtcDateTime(date: Date, showLocal: boolean): string {
  const day = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  return `${day}, ${formatUtcTime(date, showLocal)}`;
}
