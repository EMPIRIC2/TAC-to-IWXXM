/**
 * Display preferences: colour vision, text size, larger report text,
 * underline links, reduce motion, and Beta features.
 *
 * Stored in the browser and written to `<html>` as data attributes that
 * `styles/theme.css` reads. The theme itself (light, dark, high contrast)
 * is stored by the theme provider.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: tech-spec TR-U01 TR-U02 TR-U06 TR-U10]
 */

/** Browser storage key for display preferences. */
export const DISPLAY_PREFERENCES_STORAGE_KEY = 'tac-to-iwxxm.display-preferences';

/** Window event sent after display preferences change in this tab. */
export const DISPLAY_PREFERENCES_EVENT = 'tac-display-preferences';

/** Theme choices. `system` follows the device light or dark setting. */
export const THEME_OPTIONS = [
  { id: 'system', label: 'Match system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'hc', label: 'High contrast' },
  { id: 'hcd', label: 'High contrast dark' },
] as const;

/** Themes that the stylesheet defines (`data-theme` values). */
export const THEME_IDS = ['light', 'dark', 'hc', 'hcd'];

/** Colour-vision choices (`data-cv` values). */
export const COLOUR_VISION_OPTIONS = [
  { id: 'std', label: 'Standard', hint: 'Green, amber, red and blue' },
  { id: 'rg', label: 'Red-green safe', hint: 'For protanopia and deuteranopia' },
  { id: 'by', label: 'Blue-yellow safe', hint: 'For tritanopia' },
  { id: 'mono', label: 'Shades only', hint: 'Greys, with words and shapes' },
] as const;

/** Text-size choices (`data-text-size` values) with the root size in px. */
export const TEXT_SIZE_OPTIONS = [
  { id: 'small', label: 'Small', px: 12.25 },
  { id: 'standard', label: 'Standard', px: 14 },
  { id: 'large', label: 'Large', px: 16 },
  { id: 'extra-large', label: 'Extra large', px: 18 },
] as const;

/** Labels and hints for the display controls on the Preferences page. */
export const DISPLAY_COPY = {
  heading: 'Appearance and accessibility',
  intro: 'Saved on this device. Changes apply at once.',
  theme: 'Theme',
  colourVision: 'Colour vision',
  colourVisionHint:
    'Status always has a word and a shape as well, so colour is never the only signal.',
  textSize: 'Text size',
  largerReportText: 'Larger report text',
  largerReportTextHint: 'Show TAC and IWXXM two sizes larger than other text',
  underlineLinks: 'Underline links',
  underlineLinksHint: 'Links stay underlined, not marked by colour alone',
  reduceMotion: 'Reduce motion',
  reduceMotionHint: 'Turn off panel and drawer animations',
  betaHeading: 'Beta features',
  showBeta: 'Show Beta features',
  showBetaHint: 'Still being tested. Do not rely on them for operational decisions.',
  betaOn: 'On',
  betaOff: 'Off',
  betaAdds: 'Turning this on adds to the menu',
} as const;

/** What "Show Beta features" adds to the menu, with one line each. */
export const BETA_FEATURE_NOTES = [
  {
    id: 'live-map',
    label: 'Live map',
    hint: 'Stations on a map, coloured by the metric you pick.',
  },
  {
    id: 'live-feed',
    label: 'Live feed',
    hint: 'Reports as they arrive, with the conversion result.',
  },
  {
    id: 'station-health',
    label: 'Station health',
    hint: 'Which stations met ICAO and WMO standards, and compare them.',
  },
  {
    id: 'dissemination',
    label: 'Dissemination and WIS2 setup',
    hint: 'Send bulletins through the CMO WIS2 node or EDIS. Needs sign-in.',
  },
] as const;

/**
 * Colour-vision mode id.
 * @example
 * const _ = true;
 */
export type ColourVision = (typeof COLOUR_VISION_OPTIONS)[number]['id'];

/**
 * Text-size id.
 * @example
 * const _ = true;
 */
export type TextSize = (typeof TEXT_SIZE_OPTIONS)[number]['id'];

/**
 * Display preferences kept in browser storage.
 * @example
 * const _ = true;
 */
export interface DisplayPreferences {
  /** Colour-vision mode for status colours. */
  colourVision: ColourVision;
  /** Root text size. */
  textSize: TextSize;
  /** Show TAC and IWXXM two sizes larger than other text. */
  largerReportText: boolean;
  /** Keep links underlined. */
  underlineLinks: boolean;
  /** Turn off animations. */
  reduceMotion: boolean;
  /** Show Beta pages in the menu. */
  showBeta: boolean;
}

/**
 * Defaults: standard colours and text, links underlined, Beta off.
 * @example
 * const _ = true;
 */
export function defaultDisplayPreferences(): DisplayPreferences {
  return {
    colourVision: 'std',
    textSize: 'standard',
    largerReportText: false,
    underlineLinks: true,
    reduceMotion: false,
    showBeta: false,
  };
}

/**
 * Return `value` when it is one of the option ids; otherwise the fallback.
 */
function pickId<T extends string>(
  options: readonly { id: T }[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option.id === value)?.id ?? fallback;
}

/**
 * Return `value` when it is a boolean; otherwise the fallback.
 */
function pickFlag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Normalize a stored value. A bad shape or field gives the default.
 *
 * @param input - Parsed storage value
 * @returns Complete display preferences
 * @example
 * const _ = true;
 */
export function normalizeDisplayPreferences(input: unknown): DisplayPreferences {
  const defaults = defaultDisplayPreferences();
  if (typeof input !== 'object' || input === null) {
    return defaults;
  }
  const raw = input as Record<string, unknown>;
  return {
    colourVision: pickId(
      COLOUR_VISION_OPTIONS,
      raw.colourVision,
      defaults.colourVision,
    ),
    textSize: pickId(TEXT_SIZE_OPTIONS, raw.textSize, defaults.textSize),
    largerReportText: pickFlag(raw.largerReportText, defaults.largerReportText),
    underlineLinks: pickFlag(raw.underlineLinks, defaults.underlineLinks),
    reduceMotion: pickFlag(raw.reduceMotion, defaults.reduceMotion),
    showBeta: pickFlag(raw.showBeta, defaults.showBeta),
  };
}

/**
 * Read display preferences from browser storage.
 *
 * @returns Stored preferences, or the defaults when storage is empty or unreadable
 * @example
 * const _ = true;
 */
export function readDisplayPreferences(): DisplayPreferences {
  try {
    const stored = localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY);
    return normalizeDisplayPreferences(stored ? JSON.parse(stored) : null);
  } catch {
    return defaultDisplayPreferences();
  }
}

/**
 * Write display preferences to `<html>` so the stylesheet applies them.
 *
 * @param preferences - Preferences to apply
 * @example
 * const _ = true;
 */
export function applyDisplayPreferences(preferences: DisplayPreferences): void {
  const { dataset } = document.documentElement;
  dataset.cv = preferences.colourVision;
  dataset.textSize = preferences.textSize;
  dataset.reportText = preferences.largerReportText ? 'large' : 'standard';
  dataset.underlineLinks = String(preferences.underlineLinks);
  dataset.reduceMotion = String(preferences.reduceMotion);
}

/**
 * Change display preferences: store them and tell this tab. The theme
 * provider applies them.
 *
 * @param patch - Fields to change
 * @returns Preferences after the change
 * @example
 * const _ = true;
 */
export function writeDisplayPreferences(
  patch: Partial<DisplayPreferences>,
): DisplayPreferences {
  const next = normalizeDisplayPreferences({ ...readDisplayPreferences(), ...patch });
  try {
    localStorage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode). The change still applies now.
  }
  window.dispatchEvent(new CustomEvent(DISPLAY_PREFERENCES_EVENT, { detail: next }));
  return next;
}
