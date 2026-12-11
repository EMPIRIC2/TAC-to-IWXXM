/**
 * TC-SH-016 - search box routing and typeahead hook.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const fetchStationHealthStationSearch = vi.fn();
vi.mock('./stationHealthApi', () => ({
  fetchStationHealthStationSearch: (...args: unknown[]) =>
    fetchStationHealthStationSearch(...args),
}));

import {
  classifyStationSearch,
  STATION_HEALTH_SEARCH_DEBOUNCE_MS,
  useStationHealthSuggestions,
} from './stationHealthSearch';

describe('classifyStationSearch', () => {
  it('returns nothing for blank text', () => {
    expect(classifyStationSearch('   ')).toEqual({});
  });

  it('routes ICAO lists, prefixes and short tokens to icao', () => {
    expect(classifyStationSearch('ttpp, mzbz')).toEqual({ icao: 'TTPP,MZBZ' });
    expect(classifyStationSearch('MK*')).toEqual({ icao: 'MK*' });
    expect(classifyStationSearch('TT')).toEqual({ icao: 'TT' });
    expect(classifyStationSearch('TTPP MZBZ')).toEqual({ icao: 'TTPP,MZBZ' });
  });

  it('caps the list at 50 entries', () => {
    const many = Array.from({ length: 60 }, (_, i) => `K${String(i).padStart(3, '0')}`);
    expect(classifyStationSearch(many.join(',')).icao?.split(',')).toHaveLength(50);
  });

  it('routes names to q and trims to 32 chars', () => {
    expect(classifyStationSearch('Piarco')).toEqual({ q: 'Piarco' });
    expect(classifyStationSearch('a'.repeat(40))).toEqual({ q: 'a'.repeat(32) });
  });
});

describe('useStationHealthSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchStationHealthStationSearch.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns no rows when disabled, blank, or already a list', () => {
    const { result, rerender } = renderHook(
      ({ value, enabled }: { value: string; enabled: boolean }) =>
        useStationHealthSuggestions(value, enabled),
      { initialProps: { value: 'TT', enabled: false } },
    );
    expect(result.current).toEqual([]);
    rerender({ value: '  ', enabled: true });
    rerender({ value: 'TTPP,MZBZ', enabled: true });
    act(() => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS + 10);
    });
    expect(fetchStationHealthStationSearch).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);
  });

  it('fetches after the debounce and stores rows', async () => {
    fetchStationHealthStationSearch.mockResolvedValue({
      stations: [{ icao: 'TTPP', name: 'Piarco' }],
    });
    const { result } = renderHook(() => useStationHealthSuggestions('tt', true));
    act(() => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS - 1);
    });
    expect(fetchStationHealthStationSearch).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(2);
      await Promise.resolve();
    });
    expect(fetchStationHealthStationSearch).toHaveBeenCalledWith(
      'tt',
      expect.objectContaining({ limit: 8 }),
    );
    expect(result.current).toEqual([{ icao: 'TTPP', name: 'Piarco' }]);
  });

  it('falls back to an empty list when stations is missing or the request fails', async () => {
    fetchStationHealthStationSearch.mockResolvedValue({});
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useStationHealthSuggestions(value, true),
      { initialProps: { value: 'tt' } },
    );
    await act(async () => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS + 1);
      await Promise.resolve();
    });
    expect(result.current).toEqual([]);
    fetchStationHealthStationSearch.mockRejectedValue(new Error('boom'));
    rerender({ value: 'ttp' });
    await act(async () => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS + 1);
      await Promise.resolve();
    });
    expect(result.current).toEqual([]);
  });

  it('ignores results and errors that land after the value changed', async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    let rejectSecond: (reason: unknown) => void = () => {};
    fetchStationHealthStationSearch
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectSecond = reject;
          }),
      )
      .mockResolvedValue({ stations: [] });
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useStationHealthSuggestions(value, true),
      { initialProps: { value: 'tt' } },
    );
    act(() => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS + 1);
    });
    rerender({ value: 'ttp' });
    act(() => {
      vi.advanceTimersByTime(STATION_HEALTH_SEARCH_DEBOUNCE_MS + 1);
    });
    rerender({ value: 'ttpp' });
    await act(async () => {
      resolveFirst({ stations: [{ icao: 'STALE' }] });
      rejectSecond(new Error('late'));
      await Promise.resolve();
    });
    expect(result.current).toEqual([]);
  });
});
