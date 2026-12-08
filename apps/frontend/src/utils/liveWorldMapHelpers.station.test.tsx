/**
 * ICAO station marker and drill-down popup helpers.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import L from 'leaflet';
import type { StationCluster } from '@/utils/liveMapStationCluster';
import type { LivePlace } from '@/utils/liveMap';
import {
  centerPopup,
  drawPlace,
  drawStationIcaoMarker,
  nameLayer,
  openOnKey,
  paintHover,
  paintStationIcaoHover,
  placesMatch,
  pointOf,
  redrawCanvas,
  showClusterPopup,
  showPopup,
  showStationDrilldownPopup,
} from './liveWorldMapHelpers';

const layerStub = {
  addTo: vi.fn(function addTo(this: unknown) {
    return this;
  }),
  bindPopup: vi.fn(),
  openPopup: vi.fn(),
  getPopup: vi.fn(() => ({ update: vi.fn() })),
  setIcon: vi.fn(),
};

vi.mock('leaflet', () => ({
  default: {
    divIcon: vi.fn((opts: { html: string }) => opts),
    marker: vi.fn(() => ({ ...layerStub })),
    polyline: vi.fn(() => ({ ...layerStub })),
    circle: vi.fn(() => ({ ...layerStub })),
    circleMarker: vi.fn(() => ({ ...layerStub })),
    polygon: vi.fn(() => ({ ...layerStub })),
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

  it('covers small exported helpers', () => {
    expect(placesMatch([], [])).toBe(true);
    expect(placesMatch([], cluster.members)).toBe(false);
    expect(pointOf(cluster.members[0]!)).toEqual([40.6, -73.7]);
    const element = document.createElement('div');
    const layer = {
      getElement: () => element,
    } as unknown as L.Layer;
    nameLayer(layer, 'KJFK');
    expect(element.getAttribute('aria-label')).toBe('KJFK');
    nameLayer({} as L.Layer, 'skip');
    redrawCanvas({ options: { renderer: { _update: vi.fn() } } } as unknown as L.Map);
    redrawCanvas({
      options: { renderer: { _map: map, _update: vi.fn() } },
    } as unknown as L.Map);
    showPopup(
      { ...layerStub } as unknown as L.Layer,
      { ...cluster.members[0]!, reports: [] },
      [],
      map,
      vi.fn(),
      vi.fn(),
    );
    showPopup(
      { ...layerStub } as unknown as L.Layer,
      cluster.members[0]!,
      [],
      map,
      vi.fn(),
      vi.fn(),
    );
    expect(renderMock).toHaveBeenCalled();
    drawStationIcaoMarker(map, 'EGLL', [51.5, -0.45], 10);
  });

  it('openOnKey only reacts to Enter and Space', () => {
    const open = vi.fn();
    openOnKey({ originalEvent: { key: 'x' } }, open);
    expect(open).not.toHaveBeenCalled();
    const preventDefault = vi.fn();
    openOnKey({ originalEvent: { key: ' ', preventDefault } }, open);
    expect(open).toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalled();
  });

  it('draws ICAO marker and paints hover', () => {
    const path = { setStyle: vi.fn() };
    paintHover(path as unknown as L.Layer, cluster.members[0]!, true);
    paintHover(path as unknown as L.Layer, cluster.members[0]!, false);
    drawStationIcaoMarker(map, 'KJFK', [40.6, -73.7], 0);
    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({ className: 'live-map-icao-marker' }),
    );
    const marker = { setIcon: vi.fn() };
    paintStationIcaoHover(marker as unknown as L.Layer, 'KJFK', true);
    expect(marker.setIcon).toHaveBeenCalled();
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

  it('centerPopup pans the popup midpoint to the map centre', () => {
    const element = document.createElement('div');
    Object.defineProperty(element, 'offsetHeight', { value: 400 });
    const panBy = vi.fn();
    const panMap = {
      getSize: () => ({ x: 800, y: 600 }),
      latLngToContainerPoint: () => ({ x: 500, y: 550 }),
      panBy,
    } as unknown as L.Map;
    const layer = {
      getPopup: () => ({
        getLatLng: () => ({ lat: 1, lng: 2 }),
        getElement: () => element,
      }),
    } as unknown as L.Layer;
    centerPopup(layer, panMap);
    expect(panBy).toHaveBeenCalledWith([100, 50], { animate: true });
  });

  it('centerPopup leaves the map alone without an open popup', () => {
    const panBy = vi.fn();
    const panMap = { panBy } as unknown as L.Map;
    centerPopup({ ...layerStub } as unknown as L.Layer, panMap);
    expect(panBy).not.toHaveBeenCalled();
  });

  it('opens station drill-down popup', () => {
    const layer = { ...layerStub };
    const roots: import('react-dom/client').Root[] = [];
    const staleRoot = { unmount: vi.fn() };
    roots.push(staleRoot as unknown as import('react-dom/client').Root);
    showStationDrilldownPopup(
      layer as unknown as L.Layer,
      cluster,
      roots,
      map,
      vi.fn(),
      vi.fn(),
    );
    expect(staleRoot.unmount).toHaveBeenCalled();
    expect(renderMock).toHaveBeenCalled();
    expect(layer.openPopup).toHaveBeenCalled();
  });

  it('showClusterPopup renders sole and multi-report clusters', () => {
    const layer = { ...layerStub };
    const roots: import('react-dom/client').Root[] = [];
    const staleRoot = { unmount: vi.fn() };
    roots.push(staleRoot as unknown as import('react-dom/client').Root);
    showClusterPopup(
      layer as unknown as L.Layer,
      cluster,
      roots,
      map,
      vi.fn(),
      vi.fn(),
    );
    expect(staleRoot.unmount).toHaveBeenCalled();
    expect(renderMock).toHaveBeenCalled();

    renderMock.mockClear();
    const multi: StationCluster = {
      ...cluster,
      members: [
        cluster.members[0]!,
        {
          place_key: 'KJFK',
          product: 'taf',
          latitude: 40.6,
          longitude: -73.7,
          reports: [{ tac: 'TAF KJFK', observed_at: '2026-01-01T11:00:00Z' }],
        },
      ],
    };
    showClusterPopup(layer as unknown as L.Layer, multi, [], map, vi.fn(), vi.fn());
    expect(renderMock).toHaveBeenCalled();
  });

  it('showClusterPopup returns early when cluster has no choices', () => {
    const empty: StationCluster = {
      ...cluster,
      members: [{ ...cluster.members[0]!, reports: [] }],
    };
    const layer = { ...layerStub };
    showClusterPopup(layer as unknown as L.Layer, empty, [], map, vi.fn(), vi.fn());
    expect(renderMock).not.toHaveBeenCalled();
  });
});
