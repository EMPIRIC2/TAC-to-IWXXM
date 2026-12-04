import { describe, expect, it } from 'vitest';

import {
  CONVERT_TUTORIAL_FALLBACK,
  CONVERT_TUTORIAL_UI_VERSION,
  dismissStepPrompts,
  pinnedTutorial,
  shouldShowStepPrompts,
} from './convertTutorial';

describe('convertTutorial', () => {
  it('S: pins matching uiVersion', () => {
    const cfg = {
      ...CONVERT_TUTORIAL_FALLBACK,
      title: 'Pinned',
      uiVersion: CONVERT_TUTORIAL_UI_VERSION,
    };
    expect(pinnedTutorial(cfg).title).toBe('Pinned');
  });

  it('F: mismatched version falls back', () => {
    const cfg = { ...CONVERT_TUTORIAL_FALLBACK, uiVersion: '9.9.9', title: 'Old' };
    expect(pinnedTutorial(cfg).title).toBe(CONVERT_TUTORIAL_FALLBACK.title);
  });

  it('M: dismiss step prompts create/update storage', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    expect(shouldShowStepPrompts(storage)).toBe(true);
    dismissStepPrompts(storage);
    expect(shouldShowStepPrompts(storage)).toBe(false);
  });
});
