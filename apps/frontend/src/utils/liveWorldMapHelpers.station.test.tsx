/**
 * ICAO station marker and drill-down popup helpers.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import L from 'leaflet';
import type { StationCluster } from '@/utils/liveMapStationCluster';
import type { LivePlace } from '@/utils/liveMap';
import { drawPlace } from './liveWorldMapHelpers';

const layerStub = {
  addTo: vi.fn(function addTo(this: unknown) {
    return this;
  }),
  bindPopup: vi.fn(),
  openPopup: vi.fn(),
  getPopup: vi.fn(() => ({ update: vi.fn() })),
  setIcon: vi.fn(),
  closePopup: vi.fn(),
};

vi.mock('leaflet', () => ({
  default: {
    divIcon: vi.fn((opts: { html: string }) => opts),
    marker: vi.fn(() => ({ ...layerStub })),
    polyline: vi.fn(() => ({ ...layerStub })),
    circle: vi.fn(() => ({ ...layerStub })),
    circleMarker: vi.fn(() => ({ ...layerStub })),
    polygon: vi.fn(() => ({ ...layerStub })),
    latLngBounds: vi.fn((corners: unknown) => ({ corners })),
    Polyline: { prototype: { _containsPoint: vi.fn(() => true) } },
  },
}));

const renderMock = vi.fn();
const unmountMock = vi.fn();

vi.mock('react-dom/client', () => ({
  createRoot: vi.fn(() => ({
    render: renderMock,
    unmount: unmountMock,
  })),
}));

const cluster: StationCluster = {
  stationKey: 'KJFK',
  latitude: 40.6,
  longitude: -73.7,
  members: [
    {
      place_key: 'KJFK',
      product: 'metar',
      latitude: 40.6,
      longitude: -73.7,
      reports: [{ tac: 'METAR KJFK', observed_at: '2026-01-01T12:00:00Z' }],
    },
  ],
};

const map = {
  getSize: () => ({ x: 800, y: 600 }),
} as unknown as L.Map;

describe('liveWorldMapHelpers station paths', () => {
  beforeEach(() => {
    renderMock.mockClear();
    unmountMock.mockClear();
  });

  it('drawPlace paints line and circle geometries', () => {
    const linePlace: LivePlace = {
      place_key: 'rte',
      product: 'sigmet',
      latitude: 1,
      longitude: 2,
      geometry: {
        kind: 'line',
        coordinates: [
          [1, 2],
          [3, 4],
        ],
      },
      reports: [{ tac: 'X', observed_at: 't' }],
    };
    const circlePlace: LivePlace = {
      place_key: 'rad',
      product: 'airmet',
      latitude: 5,
      longitude: 6,
      geometry: { kind: 'circle', radius_m: 12_000 },
      reports: [{ tac: 'Y', observed_at: 't' }],
    };
    drawPlace(map, linePlace, undefined, 0);
    drawPlace(map, circlePlace, undefined, 0);
    const polyLayer = vi.mocked(L.polyline).mock.results.at(-1)?.value as {
      _containsPoint?: (point: { x: number; y: number }) => boolean;
    };
    expect(polyLayer._containsPoint).toBeUndefined();
    const circleLayer = vi.mocked(L.circle).mock.results.at(-1)?.value as {
      _containsPoint?: (point: { distanceTo: () => number }) => boolean;
      _point?: { x: number; y: number };
      _radius?: number;
    };
    expect(circleLayer._containsPoint?.({ distanceTo: () => 0 })).toBe(false);
    circleLayer._point = { x: 0, y: 0 };
    circleLayer._radius = 10;
    expect(circleLayer._containsPoint?.({ distanceTo: () => 10 })).toBe(true);
    const polygonPlace: LivePlace = {
      place_key: 'poly',
      product: 'sigmet',
      latitude: 1,
      longitude: 2,
      geometry: {
        kind: 'polygon',
        coordinates: [
          [1, 2],
          [2, 3],
          [1, 3],
        ],
      },
      reports: [{ tac: 'Z', observed_at: 't' }],
    };
    drawPlace(map, polygonPlace, undefined, 0);
    const poly = vi.mocked(L.polygon).mock.results.at(-1)?.value as {
      _containsPoint?: (point: { x: number; y: number }) => boolean;
      _clickTolerance?: () => number;
    };
    expect(poly._containsPoint?.({ x: 1, y: 2 })).toBe(true);
    expect(poly._clickTolerance?.()).toBeGreaterThan(0);
    expect(L.polyline).toHaveBeenCalled();
    expect(L.circle).toHaveBeenCalled();
    const pointLayer = drawPlace(map, cluster.members[0]!, [40.6, -73.7], 0) as {
      _clickTolerance?: () => number;
    };
    expect(pointLayer._clickTolerance?.()).toBeGreaterThan(0);
  });
});
