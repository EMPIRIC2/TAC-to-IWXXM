/**
 * Leaflet host mount hook for Live map.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { MapBounds } from '@/utils/liveMap';

const { leafletMap, mapRefHolder } = vi.hoisted(() => {
  const leafletMap = {
    on: vi.fn(),
    remove: vi.fn(),
    getZoom: vi.fn(() => 3),
    getBounds: vi.fn(() => ({
      getWest: () => -10,
      getSouth: () => 5,
      getEast: () => 10,
      getNorth: () => 15,
    })),
    options: {} as { renderer?: { _update: () => void } },
    invalidateSize: vi.fn(),
    setView: vi.fn(),
  };
  leafletMap.setView.mockReturnValue(leafletMap);
  const mapRefHolder = { current: leafletMap };
  return { leafletMap, mapRefHolder };
});

const { tileLayerStub } = vi.hoisted(() => ({
  tileLayerStub: { addTo: vi.fn() },
}));

vi.mock('leaflet', () => ({
  default: {
    canvas: vi.fn(() => ({})),
    map: vi.fn(() => mapRefHolder.current),
    tileLayer: vi.fn(() => tileLayerStub),
  },
}));

import { useLiveWorldMapLeafletHost } from './useLiveWorldMapLeafletHost';

describe('useLiveWorldMapLeafletHost', () => {
  afterEach(() => {
    vi.clearAllMocks();
    leafletMap.setView.mockReturnValue(leafletMap);
  });

  it('mounts Leaflet and publishes bounds/zoom', () => {
    const host = { current: document.createElement('div') };
    const mapRef = { current: null as import('leaflet').Map | null };
    const setBounds = vi.fn<(bounds: MapBounds) => void>();
    const setZoom = vi.fn<(zoom: number) => void>();

    const { unmount } = renderHook(() =>
      useLiveWorldMapLeafletHost(host, mapRef, setBounds, setZoom),
    );

    expect(mapRef.current).toBe(leafletMap);
    expect(setBounds).toHaveBeenCalled();
    expect(setZoom).toHaveBeenCalledWith(3);
    expect(leafletMap.on).toHaveBeenCalledWith('moveend', expect.any(Function));
    unmount();
    expect(mapRef.current).toBeNull();
    expect(leafletMap.remove).toHaveBeenCalled();
  });
});
