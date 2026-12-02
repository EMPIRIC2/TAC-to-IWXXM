import { afterEach, describe, expect, it } from 'vitest';
import {
  LIVE_WORKBENCH_PREFS_KEY,
  defaultLiveWorkbenchPreferences,
  normalizeLiveWorkbenchPreferences,
  readLiveWorkbenchPreferences,
  writeLiveWorkbenchPreferences,
} from './liveWorkbenchPreferences';

describe('liveWorkbenchPreferences matrix', () => {
  afterEach(() => localStorage.removeItem(LIVE_WORKBENCH_PREFS_KEY));
  it('S/V+: defaults', () => {
    expect(readLiveWorkbenchPreferences()).toEqual(defaultLiveWorkbenchPreferences());
  });
  it('M create + V+', () => {
    const next = writeLiveWorkbenchPreferences({
      liveValidation: true,
      liveIwxxm: false,
    });
    expect(readLiveWorkbenchPreferences()).toEqual(next);
  });
  it('M update forces iwxxm off', () => {
    writeLiveWorkbenchPreferences({ liveValidation: true, liveIwxxm: true });
    expect(writeLiveWorkbenchPreferences({ liveValidation: false })).toEqual({
      liveValidation: false,
      liveIwxxm: false,
    });
  });
  it('F/V− corrupt', () => {
    localStorage.setItem(LIVE_WORKBENCH_PREFS_KEY, '{bad');
    expect(readLiveWorkbenchPreferences()).toEqual(defaultLiveWorkbenchPreferences());
  });
  it('F/V− non-object', () => {
    expect(normalizeLiveWorkbenchPreferences([])).toEqual(
      defaultLiveWorkbenchPreferences(),
    );
  });
});

it('V−: non-boolean fields fall back to defaults', () => {
  expect(
    normalizeLiveWorkbenchPreferences({
      liveValidation: 'yes',
      liveIwxxm: 1,
    }),
  ).toEqual(defaultLiveWorkbenchPreferences());
});

it('M: write dispatches preference event', () => {
  const seen: unknown[] = [];
  const handler = (event: Event) => {
    seen.push((event as CustomEvent).detail);
  };
  window.addEventListener('tac-live-workbench-preferences', handler);
  writeLiveWorkbenchPreferences({ liveIwxxm: false });
  window.removeEventListener('tac-live-workbench-preferences', handler);
  expect(seen[0]).toEqual({ liveValidation: true, liveIwxxm: false });
});
