import { renderHook, waitFor } from '@testing-library/react';
import type L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_MAP_ERROR, LIVE_MAP_REFRESH_MS } from '@/utils/liveMap';
import type { LivePlace, MapBounds } from '@/models/liveMap';
import { useFocusStationFly, useLiveWorldMapFetch } from './useLiveWorldMapEffects';

const BOUNDS: MapBounds = { west: -80, south: 30, east: -70, north: 45 };

function sinks() {
  return {
    setPlaces: vi.fn(),
    setError: vi.fn(),
    setPhase: vi.fn(),
    setRefreshTick: vi.fn(),
  };
}

describe('useLiveWorldMapFetch', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks again every minute while the map is open', () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => undefined));
    const to = sinks();
    const { unmount } = renderHook(() => useLiveWorldMapFetch(BOUNDS, 'metar', 0, to));
    vi.advanceTimersByTime(LIVE_MAP_REFRESH_MS);
    expect(to.setPhase).toHaveBeenCalledWith('refreshing');
    const next = to.setRefreshTick.mock.calls[0]![0] as (tick: number) => number;
    expect(next(4)).toBe(5);
    unmount();
    vi.advanceTimersByTime(LIVE_MAP_REFRESH_MS);
    expect(to.setRefreshTick).toHaveBeenCalledTimes(1);
  });

  it('clears the map and says so when loading fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'));
    const to = sinks();
    renderHook(() => useLiveWorldMapFetch(BOUNDS, 'metar', 0, to));
    await waitFor(() => expect(to.setError).toHaveBeenCalledWith(LIVE_MAP_ERROR));
    expect(to.setPlaces).toHaveBeenCalledWith([]);
  });

  it('says nothing when the request was cancelled', async () => {
    const cancelled = new DOMException('stop', 'AbortError');
    const fetching = vi.spyOn(globalThis, 'fetch').mockRejectedValue(cancelled);
    const to = sinks();
    renderHook(() => useLiveWorldMapFetch(BOUNDS, 'metar', 0, to));
    await waitFor(() => expect(fetching).toHaveBeenCalled());
    await Promise.resolve();
    expect(to.setError).not.toHaveBeenCalled();
  });
});

describe('useFocusStationFly', () => {
  const place: LivePlace = {
    place_key: 'KJFK',
    product: 'metar',
    latitude: 40.6,
    longitude: -73.8,
    reports: [],
  };

  it('flies to the station once, and waits until it is loaded', () => {
    const flyTo = vi.fn();
    const mapRef = { current: { flyTo } as unknown as L.Map };
    const flownTo = { current: '' };
    const { rerender } = renderHook(
      ({ places }) => useFocusStationFly(mapRef, 'KJFK', places, flownTo),
      { initialProps: { places: [] as LivePlace[] } },
    );
    expect(flyTo).not.toHaveBeenCalled();
    rerender({ places: [place] });
    rerender({ places: [{ ...place }] });
    expect(flyTo).toHaveBeenCalledTimes(1);
    expect(flyTo).toHaveBeenCalledWith([40.6, -73.8], 8);
  });
});
