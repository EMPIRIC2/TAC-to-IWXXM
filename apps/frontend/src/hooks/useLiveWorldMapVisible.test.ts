/**
 * useVisiblePlaces keeps its identity across refresh ticks when nothing changed.
 */

import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { LivePlace } from '@/utils/liveMap';
import {
  useCountryNames,
  useVisiblePlaces,
  type VisibleFilters,
} from './useLiveWorldMapVisible';

const kjfk: LivePlace = {
  place_key: 'KJFK',
  product: 'metar',
  latitude: 40.6,
  longitude: -73.7,
  geometry: { kind: 'point' },
  reports: [
    {
      observed_at: new Date(Date.now() - 5 * 60_000).toISOString(),
      tac: 'METAR KJFK 081200Z 18012KT',
    },
  ],
};

const filters: VisibleFilters = {
  country: 'all',
  region: 'all',
  timePreset: 'latest',
  phenomena: new Set(),
  activeOnly: false,
};

describe('useVisiblePlaces', () => {
  it('returns the same array across refresh ticks and equal refetches', () => {
    const { result, rerender } = renderHook(
      ({ loaded, tick }: { loaded: LivePlace[]; tick: number }) =>
        useVisiblePlaces(loaded, filters, tick),
      { initialProps: { loaded: [kjfk], tick: 0 } },
    );
    const first = result.current;
    expect(first).toHaveLength(1);
    rerender({ loaded: [kjfk], tick: 1 });
    expect(result.current).toBe(first);
    rerender({ loaded: [{ ...kjfk }], tick: 2 });
    expect(result.current).toBe(first);
  });

  it('returns a new array when the filtered places change', () => {
    const { result, rerender } = renderHook(
      ({ loaded }: { loaded: LivePlace[] }) => useVisiblePlaces(loaded, filters, 0),
      { initialProps: { loaded: [kjfk] } },
    );
    const first = result.current;
    const newer = {
      ...kjfk,
      reports: [
        {
          observed_at: new Date(Date.now() - 60_000).toISOString(),
          tac: 'METAR KJFK 081300Z 27015KT',
        },
      ],
    };
    rerender({ loaded: [newer] });
    expect(result.current).not.toBe(first);
    expect(result.current[0]?.reports[0]?.tac).toContain('081300Z');
  });
});

describe('useCountryNames', () => {
  it('lists known countries sorted and skips unknown stations', () => {
    const { result } = renderHook(() =>
      useCountryNames([
        kjfk,
        { ...kjfk, place_key: 'ZZZZ' },
        { ...kjfk, place_key: 'EGLL' },
      ]),
    );
    expect(result.current.length).toBeGreaterThanOrEqual(1);
    expect(result.current).toEqual(
      [...result.current].sort((a, b) => a.localeCompare(b)),
    );
    expect(result.current.some((name) => /United/.test(name))).toBe(true);
  });
});
