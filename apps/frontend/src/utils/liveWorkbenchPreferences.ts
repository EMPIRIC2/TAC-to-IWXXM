/**
 * Live workbench Preferences (Live validation + Live IWXXM).
 *
 * [Corpus: product] F7 / F10 / F22 · EV-live-iwxxm-remarks-ux Issue C
 */

/** localStorage key for live workbench toggles. */
export const LIVE_WORKBENCH_PREFS_KEY = 'tac_live_workbench_preferences' as const;

/**
 * Type `LiveWorkbenchPreferences`.
 * @example
 * const _ = true;
 */
export type LiveWorkbenchPreferences = {
  liveValidation: boolean;
  liveIwxxm: boolean;
};

/**
 * Defaults: live validation and Live IWXXM on.
 * @example
 * const _ = true;
 */
export function defaultLiveWorkbenchPreferences(): LiveWorkbenchPreferences {
  return { liveValidation: true, liveIwxxm: true };
}

/**
 * Normalize a stored blob; fail closed to defaults on bad shapes.
 * @example
 * const _ = true;
 */
export function normalizeLiveWorkbenchPreferences(
  input: unknown,
): LiveWorkbenchPreferences {
  const defaults = defaultLiveWorkbenchPreferences();
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return defaults;
  }
  const record = input as Record<string, unknown>;
  const liveValidation =
    typeof record.liveValidation === 'boolean'
      ? record.liveValidation
      : defaults.liveValidation;
  const liveIwxxmRaw =
    typeof record.liveIwxxm === 'boolean' ? record.liveIwxxm : defaults.liveIwxxm;
  return {
    liveValidation,
    liveIwxxm: liveValidation ? liveIwxxmRaw : false,
  };
}

/**
 * Read live prefs from localStorage (defaults on missing/corrupt).
 * @example
 * const _ = true;
 */
export function readLiveWorkbenchPreferences(): LiveWorkbenchPreferences {
  try {
    const raw = localStorage.getItem(LIVE_WORKBENCH_PREFS_KEY);
    if (!raw) {
      return defaultLiveWorkbenchPreferences();
    }
    return normalizeLiveWorkbenchPreferences(JSON.parse(raw) as unknown);
  } catch {
    return defaultLiveWorkbenchPreferences();
  }
}

/**
 * Persist live prefs and notify Convert listeners.
 * @example
 * const _ = true;
 */
export function writeLiveWorkbenchPreferences(
  patch: Partial<LiveWorkbenchPreferences>,
): LiveWorkbenchPreferences {
  const next = normalizeLiveWorkbenchPreferences({
    ...readLiveWorkbenchPreferences(),
    ...patch,
  });
  try {
    localStorage.setItem(LIVE_WORKBENCH_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  /* v8 ignore start -- SSR/window-less hosts */
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('tac-live-workbench-preferences', { detail: next }),
    );
  }
  /* v8 ignore stop */
  return next;
}
