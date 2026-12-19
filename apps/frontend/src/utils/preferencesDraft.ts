/**
 * Preferences page draft: every setting on the page in one value. The page
 * edits the draft; Save applies and stores it; Reset puts the defaults in
 * the draft. When signed in, Save also keeps a copy in the account.
 * [Corpus: fr FR-099] [Corpus: tech-spec TR-10]
 */

import {
  defaultAppPreferences,
  normalizeAppPreferences,
  readAppPreferences,
  writeAppPreferences,
  type AppPreferences,
} from './appPreferences';
import {
  COLOUR_VISION_OPTIONS,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  defaultDisplayPreferences,
  normalizeDisplayPreferences,
  readDisplayPreferences,
  writeDisplayPreferences,
  type DisplayPreferences,
} from './displayPreferences';
import { getAccessToken } from './authService';
import { getSupabaseClient } from './supabase/client';

/**
 * Theme id stored by the theme provider.
 * @example
 * const _ = true;
 */
export type ThemeId = (typeof THEME_OPTIONS)[number]['id'];

/** Session key another page sets to open one Preferences section, such as Beta. */
export const PREFS_OPEN_SECTION_KEY = 'tac-to-iwxxm.prefs-open';

/** Browser storage key of the time the preferences were last saved. */
export const PREFERENCES_SAVED_AT_KEY = 'tac-to-iwxxm.preferences-saved-at';

/**
 * Everything the Preferences page edits.
 * @example
 * const _ = true;
 */
export interface PreferencesDraft {
  theme: ThemeId;
  display: DisplayPreferences;
  app: AppPreferences;
}

/**
 * Theme id from the provider value; unknown gives `system`.
 *
 * @param value - Stored theme
 * @returns A theme id
 * @example
 * const _ = true;
 */
export function coerceTheme(value: unknown): ThemeId {
  return THEME_OPTIONS.find((option) => option.id === value)?.id ?? 'system';
}

/**
 * Defaults for every setting.
 * @example
 * const _ = true;
 */
export function defaultDraft(): PreferencesDraft {
  return {
    theme: 'system',
    display: defaultDisplayPreferences(),
    app: defaultAppPreferences(),
  };
}

/**
 * The saved settings.
 *
 * @param theme - Theme from the provider
 * @returns Saved draft
 * @example
 * const _ = true;
 */
export function savedDraft(theme: unknown): PreferencesDraft {
  return {
    theme: coerceTheme(theme),
    display: readDisplayPreferences(),
    app: readAppPreferences(),
  };
}

/**
 * Whether two drafts differ.
 *
 * @param a - First draft
 * @param b - Second draft
 * @returns True when any setting differs
 * @example
 * const _ = true;
 */
export function draftsDiffer(a: PreferencesDraft, b: PreferencesDraft): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/**
 * Store the draft in this browser. The caller sets the theme.
 *
 * @param draft - Draft to store
 * @param now - Save time
 * @returns What was stored
 * @example
 * const _ = true;
 */
export function storeDraft(
  draft: PreferencesDraft,
  now: Date = new Date(),
): PreferencesDraft {
  const display = writeDisplayPreferences(draft.display);
  const app = writeAppPreferences(draft.app);
  try {
    localStorage.setItem(PREFERENCES_SAVED_AT_KEY, now.toISOString());
  } catch {
    // Storage blocked: the change applies in this tab only.
  }
  return { theme: draft.theme, display, app };
}

/**
 * Keep a copy in the account (signed in only). Failures are reported, not thrown.
 *
 * @param draft - Saved draft
 * @param now - Save time
 * @returns True when the account has the copy
 * @example
 * const _ = true;
 */
export async function pushDraftToAccount(
  draft: PreferencesDraft,
  now: Date = new Date(),
): Promise<boolean> {
  if (!getAccessToken()) {
    return false;
  }
  try {
    const { error } = await getSupabaseClient().auth.updateUser({
      data: { preferences: draft, preferences_saved_at: now.toISOString() },
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Whether the account copy's save time is later than this browser's.
 *
 * @param savedAt - Account save time
 * @returns True when the account copy should replace this browser's
 * @example
 * const _ = true;
 */
export function accountCopyIsNewer(savedAt: unknown): boolean {
  const remoteAt = typeof savedAt === 'string' ? Date.parse(savedAt) : NaN;
  const localAt = Date.parse(localStorage.getItem(PREFERENCES_SAVED_AT_KEY) ?? '');
  return !Number.isNaN(remoteAt) && (Number.isNaN(localAt) || localAt < remoteAt);
}

/**
 * The account copy when it is newer than this browser's.
 *
 * @returns Draft from the account, or null
 * @example
 * const _ = true;
 */
export async function newerAccountDraft(): Promise<PreferencesDraft | null> {
  const token = getAccessToken();
  if (!token) {
    return null;
  }
  try {
    const { data } = await getSupabaseClient().auth.getUser(token);
    const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
    const stored = meta.preferences as Partial<PreferencesDraft> | undefined;
    if (!stored || !accountCopyIsNewer(meta.preferences_saved_at)) {
      return null;
    }
    return {
      theme: coerceTheme(stored.theme),
      display: normalizeDisplayPreferences(stored.display),
      app: normalizeAppPreferences(stored.app),
    };
  } catch {
    return null;
  }
}

/**
 * Answer line for Accessibility, such as "Standard colours. Standard text."
 *
 * @param display - Display settings
 * @returns One line
 * @example
 * const _ = true;
 */
export function accessibilityAnswer(display: DisplayPreferences): string {
  const cv = COLOUR_VISION_OPTIONS.find(
    (option) => option.id === display.colourVision,
  )?.label;
  const size = TEXT_SIZE_OPTIONS.find(
    (option) => option.id === display.textSize,
  )?.label;
  return `${cv} colours. ${size} text${display.largerReportText ? ', larger report text.' : '.'}`;
}

/**
 * Answer line for Appearance, such as "Theme: match system."
 *
 * @param theme - Theme id
 * @returns One line
 * @example
 * const _ = true;
 */
export function appearanceAnswer(theme: ThemeId): string {
  const label = THEME_OPTIONS.find((option) => option.id === theme)?.label ?? '';
  return `Theme: ${label.toLowerCase()}.`;
}

/**
 * Answer line for Converting.
 *
 * @param app - Converting settings
 * @returns One line
 * @example
 * const _ = true;
 */
export function convertingAnswer(app: AppPreferences): string {
  const type =
    app.defaultReportType === 'auto'
      ? 'Auto-detect the report type.'
      : `${app.defaultReportType} by default.`;
  return `${type} ${app.keepRemarks ? 'Keep remarks.' : 'Leave out remarks.'}`;
}

/**
 * Answer line for Dissemination.
 *
 * @param app - Dissemination settings
 * @returns One line
 * @example
 * const _ = true;
 */
export function disseminationAnswer(app: AppPreferences): string {
  const format = app.format === 'both' ? 'TAC and IWXXM' : app.format.toUpperCase();
  const channel = app.channel === 'wis2' ? 'the CMO WIS2 node' : 'EDIS email';
  return `Send ${format} through ${channel}.`;
}

/**
 * Preview sizes in px for a root text size, as drawn.
 *
 * @param draft - Draft settings
 * @returns Body, small, large and report text sizes
 * @example
 * const _ = true;
 */
export function previewSizes(draft: PreferencesDraft): {
  text: number;
  small: number;
  big: number;
  tac: number;
} {
  const base =
    TEXT_SIZE_OPTIONS.find((option) => option.id === draft.display.textSize)?.px ?? 14;
  return {
    text: base,
    small: base - 1.75,
    big: base + 5,
    tac: base + (draft.display.largerReportText ? 3 : -1),
  };
}
