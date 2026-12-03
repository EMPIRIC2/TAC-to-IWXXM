/**
 * Version-pinned Convert tutorial + first-run step prompts.
 *
 * [Corpus: product §F7] [Corpus: ui-style] [Corpus: journeys]
 */

/** App UI version key used to pin tutorial media. */
export const CONVERT_TUTORIAL_UI_VERSION = '0.0.1';

/** localStorage key when operator dismisses step prompts. */
export const CONVERT_STEP_PROMPTS_DISMISS_KEY =
  'tac-iwxxm.convert.step-prompts.dismissed';

/** Same-origin path to the pinned tutorial config. */
export const CONVERT_TUTORIAL_CONFIG_URL = '/content/tutorial/convert-tutorial.json';

/**
 * Pinned tutorial config shape (mirrors public JSON).
 * @example
 * const _ = true;
 */
export interface ConvertTutorialConfig {
  uiVersion: string;
  title: string;
  videoSrc: string | null;
  posterSrc: string | null;
  audioScriptPath: string;
  shotListPath: string;
  steps: Array<{ id: string; title: string; body: string }>;
}

/** Built-in fallback when fetch fails (must match public JSON). */
export const CONVERT_TUTORIAL_FALLBACK: ConvertTutorialConfig = {
  uiVersion: CONVERT_TUTORIAL_UI_VERSION,
  title: 'Convert walkthrough',
  videoSrc: '/content/tutorial/convert-v1.mp4',
  posterSrc: null,
  audioScriptPath: '/content/tutorial/convert-v1-audio-script.md',
  shotListPath: '/content/tutorial/convert-v1-shot-list.md',
  steps: [
    {
      id: 'paste',
      title: 'Paste or open TAC',
      body: 'Put one bulletin in the editor, or turn on Multiple TAC reports and separate bulletins with ====.',
    },
    {
      id: 'options',
      title: 'Check conversion options',
      body: 'Set soft-preview and remarks options, then click Convert in the middle of the action strip.',
    },
    {
      id: 'results',
      title: 'Read the result',
      body: 'Open Results → TAC Validation. Use the status strip and TAC Validation log together. Passed means the run is clean.',
    },
    {
      id: 'fix',
      title: 'Fix findings in TAC Validation',
      body: 'In Results → TAC Validation, select a finding to jump to its TAC span. When there is no span, the detail says so plainly.',
    },
  ],
};

/**
 * Pick the tutorial entry pinned to this UI version.
 *
 * @param config - Loaded config
 * @param uiVersion - App UI version
 * @returns Config when versions match, otherwise fallback with a note via same shape
 * @example
 * const _ = true;
 */
export function pinnedTutorial(
  config: ConvertTutorialConfig | null | undefined,
  uiVersion: string = CONVERT_TUTORIAL_UI_VERSION,
): ConvertTutorialConfig {
  if (config && config.uiVersion === uiVersion) {
    return config;
  }
  return CONVERT_TUTORIAL_FALLBACK;
}

/**
 * Whether step prompts should show for a first-run operator.
 *
 * @param storage - localStorage-like
 * @returns True when not dismissed
 * @example
 * const _ = true;
 */
export function shouldShowStepPrompts(storage: {
  getItem: (key: string) => string | null;
}): boolean {
  return storage.getItem(CONVERT_STEP_PROMPTS_DISMISS_KEY) !== '1';
}

/**
 * Persist dismiss for step prompts.
 *
 * @param storage - localStorage-like
 * @example
 * const _ = true;
 */
export function dismissStepPrompts(storage: {
  setItem: (key: string, value: string) => void;
}): void {
  storage.setItem(CONVERT_STEP_PROMPTS_DISMISS_KEY, '1');
}
