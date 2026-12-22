/**
 * Display preferences as React state: first read, change in this tab, and
 * change in another tab.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: tests]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useDisplayPreferences } from './useDisplayPreferences';
import {
  DISPLAY_PREFERENCES_EVENT,
  DISPLAY_PREFERENCES_STORAGE_KEY,
  defaultDisplayPreferences,
  writeDisplayPreferences,
} from '@/utils/displayPreferences';

describe('useDisplayPreferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('starts with the defaults when storage is empty', () => {
    const { result } = renderHook(() => useDisplayPreferences());
    expect(result.current[0]).toEqual(defaultDisplayPreferences());
    expect(result.current[1]).toBe(writeDisplayPreferences);
  });

  it('starts with the stored preferences', () => {
    localStorage.setItem(
      DISPLAY_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ showBeta: true, colourVision: 'rg' }),
    );
    const { result } = renderHook(() => useDisplayPreferences());
    expect(result.current[0]).toEqual({
      ...defaultDisplayPreferences(),
      showBeta: true,
      colourVision: 'rg',
    });
  });

  it('starts with the defaults when the stored JSON is bad', () => {
    localStorage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, 'not json');
    const { result } = renderHook(() => useDisplayPreferences());
    expect(result.current[0]).toEqual(defaultDisplayPreferences());
  });

  it('follows a change made through the returned function', () => {
    const { result } = renderHook(() => useDisplayPreferences());
    let returned: unknown;
    act(() => {
      returned = result.current[1]({ textSize: 'large' });
    });
    expect(result.current[0]).toEqual({
      ...defaultDisplayPreferences(),
      textSize: 'large',
    });
    expect(returned).toEqual(result.current[0]);
  });

  it('follows the change event from another part of this tab', () => {
    const first = renderHook(() => useDisplayPreferences());
    const second = renderHook(() => useDisplayPreferences());
    act(() => {
      first.result.current[1]({ showBeta: true });
    });
    expect(second.result.current[0].showBeta).toBe(true);
  });

  it('takes the preferences from the change event, with storage unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is off');
    });
    const { result } = renderHook(() => useDisplayPreferences());
    act(() => {
      writeDisplayPreferences({ reduceMotion: true });
    });
    expect(result.current[0].reduceMotion).toBe(true);
    expect(localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY)).toBeNull();
  });

  it('reads storage again on a storage event from another tab', () => {
    const { result } = renderHook(() => useDisplayPreferences());
    localStorage.setItem(
      DISPLAY_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ colourVision: 'mono', underlineLinks: false }),
    );
    expect(result.current[0].colourVision).toBe('std');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage'));
    });
    expect(result.current[0]).toEqual({
      ...defaultDisplayPreferences(),
      colourVision: 'mono',
      underlineLinks: false,
    });
  });

  it('stops following changes after unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { result, unmount } = renderHook(() => useDisplayPreferences());
    unmount();
    expect(remove.mock.calls.map((call) => call[0])).toEqual(
      expect.arrayContaining([DISPLAY_PREFERENCES_EVENT, 'storage']),
    );
    writeDisplayPreferences({ showBeta: true });
    window.dispatchEvent(new StorageEvent('storage'));
    expect(result.current[0].showBeta).toBe(false);
  });
});
