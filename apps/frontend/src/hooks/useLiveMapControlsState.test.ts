/** useLiveMapControlsState starts on Stations mode with every filter open. */
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLiveMapControlsState } from './useLiveMapControlsState';

describe('useLiveMapControlsState', () => {
  it('starts on Stations mode, latest reports, Celsius, and updates on set', () => {
    const { result } = renderHook(() => useLiveMapControlsState());
    expect(result.current.displayMode).toBe('stations');
    expect(result.current.timePreset).toBe('latest');
    expect(result.current.tempUnit).toBe('C');
    expect(result.current.off.size).toBe(0);
    expect(result.current.activeTouched).toBe(false);
    act(() => {
      result.current.setCountry('US');
      result.current.setTempUnit('F');
    });
    expect(result.current.country).toBe('US');
    expect(result.current.tempUnit).toBe('F');
  });
});
