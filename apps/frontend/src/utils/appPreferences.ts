/**
 * Time, converting and dissemination preferences.
 *
 * Kept in browser storage. The default report type is also written to the
 * Convert preferences (`metar_converter_preferences.product`), which Convert
 * already reads when it starts.
 * [Corpus: fr FR-099] [Corpus: tech-spec TR-10]
 */

import { isGlossaryHoverEnabled } from './glossaryHoverPrefs';
import {
  readLiveWorkbenchPreferences,
  writeLiveWorkbenchPreferences,
} from './liveWorkbenchPreferences';

/** Browser storage key. */
export const APP_PREFERENCES_STORAGE_KEY = 'tac-to-iwxxm.app-preferences';

/** Convert preferences key that Convert reads at start. */
export const CONVERTER_PREFERENCES_STORAGE_KEY = 'metar_converter_preferences';

/** Window event sent after these preferences change in this tab. */
export const APP_PREFERENCES_EVENT = 'tac-app-preferences';

/** Default report type choices; `auto` is Auto-detect. */
export const REPORT_TYPE_OPTIONS = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'METAR', label: 'METAR' },
  { id: 'SPECI', label: 'SPECI' },
  { id: 'TAF', label: 'TAF' },
  { id: 'SIGMET', label: 'SIGMET' },
  { id: 'AIRMET', label: 'AIRMET' },
  { id: 'VAA', label: 'VAA' },
  { id: 'TCA', label: 'TCA' },
  { id: 'SWXA', label: 'SWXA' },
  { id: 'VONA', label: 'VONA' },
] as const;

/** Dissemination channel choices. */
export const CHANNEL_OPTIONS = [
  { id: 'wis2', label: 'WIS2 (CMO central node)' },
  { id: 'edis', label: 'EDIS (email)' },
] as const;

/** Dissemination format choices. */
export const FORMAT_OPTIONS = [
  { id: 'tac', label: 'TAC' },
  { id: 'iwxxm', label: 'IWXXM' },
  { id: 'both', label: 'Both' },
] as const;

/**
 * Report type id.
 * @example
 * const _ = true;
 */
export type ReportTypeId = (typeof REPORT_TYPE_OPTIONS)[number]['id'];

/**
 * Preferences kept here.
 * @example
 * const _ = true;
 */
export interface AppPreferences {
  /** Show local time next to UTC. */
  showLocalTime: boolean;
  /** Default report type for Convert. */
  defaultReportType: ReportTypeId;
  /** Carry RMK groups into the IWXXM output. */
  keepRemarks: boolean;
  /** Convert as soon as a report without errors is pasted. */
  convertOnPaste: boolean;
  /** Results open with only status and actions. */
  startResultsCollapsed: boolean;
  /** Default dissemination channel. */
  channel: (typeof CHANNEL_OPTIONS)[number]['id'];
  /** Default dissemination format. */
  format: (typeof FORMAT_OPTIONS)[number]['id'];
  /** Glossary tips on hover over terms. */
  glossaryTips: boolean;
  /** TAC checks and decode while typing on Convert. */
  liveValidation: boolean;
  /** Live IWXXM preview while typing (needs live checks). */
  liveIwxxm: boolean;
}

/**
 * Defaults as drawn: local time on, auto-detect, keep remarks, collapsed results.
 * @example
 * const _ = true;
 */
export function defaultAppPreferences(): AppPreferences {
  return {
    showLocalTime: true,
    defaultReportType: 'auto',
    keepRemarks: true,
    convertOnPaste: false,
    startResultsCollapsed: true,
    channel: 'wis2',
    format: 'tac',
    glossaryTips: true,
    liveValidation: true,
    liveIwxxm: true,
  };
}

/**
 * Return value when it is an option id, else the fallback.
 */
function pick<T extends string>(
  options: readonly { id: T }[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option.id === value)?.id ?? fallback;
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
    defaultReportType: pick(
      REPORT_TYPE_OPTIONS,
      raw.defaultReportType,
      d.defaultReportType,
    ),
    keepRemarks: flag(raw.keepRemarks, d.keepRemarks),
    convertOnPaste: flag(raw.convertOnPaste, d.convertOnPaste),
    startResultsCollapsed: flag(raw.startResultsCollapsed, d.startResultsCollapsed),
    channel: pick(CHANNEL_OPTIONS, raw.channel, d.channel),
    format: pick(FORMAT_OPTIONS, raw.format, d.format),
    glossaryTips: flag(raw.glossaryTips, d.glossaryTips),
    liveValidation: flag(raw.liveValidation, d.liveValidation),
    liveIwxxm: flag(raw.liveValidation, true) && flag(raw.liveIwxxm, d.liveIwxxm),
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
  const live = readLiveWorkbenchPreferences();
  const stored = readJson(APP_PREFERENCES_STORAGE_KEY);
  // Settings that older pages stored elsewhere are the starting values.
  return normalizeAppPreferences({
    glossaryTips: isGlossaryHoverEnabled(),
    liveValidation: live.liveValidation,
    liveIwxxm: live.liveIwxxm,
    ...(typeof stored === 'object' && stored !== null ? stored : {}),
  });
}

/**
 * Store the preferences, copy the report type to the Convert preferences,
 * and tell this tab.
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
      JSON.stringify({
        ...base,
        product: value.defaultReportType,
        glossaryHoverEnabled: value.glossaryTips,
      }),
    );
  } catch {
    // Storage blocked: the change applies in this tab only.
  }
  writeLiveWorkbenchPreferences({
    liveValidation: value.liveValidation,
    liveIwxxm: value.liveIwxxm,
  });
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
