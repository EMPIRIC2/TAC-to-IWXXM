/**
 * ICAO station marker and drill-down popup helpers.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import L from 'leaflet';
import type { StationCluster } from '@/utils/liveMapStationCluster';
import type { IcaoRegionCluster } from '@/utils/liveMapIcaoRegions';
import type { LivePlace } from '@/utils/liveMap';
import { icaoMarkerHtml, regionChipHtml } from '@/utils/liveMapIcaoMarker';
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
import {
  drawRegionChipMarker,
  flyToRegionCluster,
  paintRegionChipHover,
  paintRegionChips,
} from './liveMapRegionChip';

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

const regionChip: IcaoRegionCluster = {
  key: 'Canada',
  name: 'Canada',
  count: 2,
  anchor: [46.5, -101.5],
  bounds: [
    [44, -123],
    [49, -80],
  ],
  members: [cluster, { ...cluster, stationKey: 'CYVR', latitude: 49, longitude: -123 }],
};

describe('liveWorldMapHelpers station paths', () => {
  beforeEach(() => {
    renderMock.mockClear();
    unmountMock.mockClear();
  });

  it('draws a region chip, paints hover, and flies into its members', () => {
    vi.mocked(L.divIcon).mockClear();
    drawRegionChipMarker(map, regionChip, 360);
    expect(L.marker).toHaveBeenCalledWith([46.5, 258.5], expect.anything());
    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'live-map-region-chip',
        html: expect.stringContaining('Canada'),
      }),
    );
    // No DOM element yet (not on the map): fall back to a fresh icon.
    const marker = { setIcon: vi.fn(), getElement: () => undefined };
    paintRegionChipHover(marker as unknown as L.Layer, regionChip, true);
    expect(marker.setIcon).toHaveBeenCalledWith(
      expect.objectContaining({ html: expect.stringContaining('0f766e') }),
    );
    // On the map: restyle the existing pill in place so clicks still land.
    const host = document.createElement('div');
    host.innerHTML = regionChipHtml('Canada', 2, false);
    const live = { setIcon: vi.fn(), getElement: () => host };
    paintRegionChipHover(live as unknown as L.Layer, regionChip, true);
    expect(live.setIcon).not.toHaveBeenCalled();
    const pill = host.querySelector<HTMLElement>(
      '[data-testid="live-map-region-chip"]',
    );
    expect(pill?.style.background).toBe('rgb(15, 118, 110)');
    expect((pill?.lastElementChild as HTMLElement).style.background).toBe(
      'rgb(17, 94, 89)',
    );
    paintRegionChipHover(live as unknown as L.Layer, regionChip, false);
    expect(pill?.style.background).toBe('rgb(17, 24, 39)');

    // No getBoundsZoom (older Leaflet / mocks): fit the bounds with padding.
    const plain = { flyTo: vi.fn(), flyToBounds: vi.fn() };
    flyToRegionCluster(plain as unknown as L.Map, regionChip, 'region');
    expect(plain.flyTo).not.toHaveBeenCalled();
    expect(plain.flyToBounds).toHaveBeenCalledWith(
      {
        corners: [
          [44, -123],
          [49, -80],
        ],
      },
      expect.objectContaining({ padding: [48, 48], maxZoom: 6 }),
    );

    // Fit zoom already reaches the next level: still fit the bounds.
    const roomy = {
      ...plain,
      flyTo: vi.fn(),
      flyToBounds: vi.fn(),
      getBoundsZoom: () => 5,
    };
    flyToRegionCluster(roomy as unknown as L.Map, regionChip, 'region');
    expect(roomy.flyTo).not.toHaveBeenCalled();
    expect(roomy.flyToBounds).toHaveBeenCalled();

    // Members span the globe: fitting would stay at the same level, so fly to
    // the centroid at the next level instead.
    const wide = { flyTo: vi.fn(), flyToBounds: vi.fn(), getBoundsZoom: () => 2 };
    flyToRegionCluster(wide as unknown as L.Map, regionChip, 'region', -360);
    expect(wide.flyToBounds).not.toHaveBeenCalled();
    expect(wide.flyTo).toHaveBeenCalledWith([46.5, -461.5], 4);
    flyToRegionCluster(wide as unknown as L.Map, regionChip, 'subregion');
    expect(wide.flyTo).toHaveBeenLastCalledWith([46.5, -101.5], 6);
  });

  it('paintRegionChips wires hover, click and keyboard dive on every chip', () => {
    const handlers = new Map<string, (event?: unknown) => void>();
    const element = document.createElement('div');
    const chipLayer = {
      ...layerStub,
      on: vi.fn((name: string, handler: (event?: unknown) => void) => {
        handlers.set(name, handler);
      }),
      getElement: () => element,
    };
    vi.mocked(L.marker).mockReturnValueOnce(chipLayer as unknown as L.Marker);
    const flying = { flyTo: vi.fn(), flyToBounds: vi.fn() } as unknown as L.Map;
    const layers = paintRegionChips(flying, [regionChip], 'region', 0);
    expect(layers).toHaveLength(1);
    expect(element.getAttribute('aria-label')).toBe('Canada, 2 stations');
    handlers.get('mouseover')?.();
    handlers.get('mouseout')?.();
    expect(chipLayer.setIcon).toHaveBeenCalledTimes(2);
    handlers.get('click')?.();
    handlers.get('keydown')?.({ originalEvent: { key: 'Enter' } });
    expect(flying.flyToBounds).toHaveBeenCalledTimes(2);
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
    // On the map: restyle the existing pill in place so clicks still land.
    const host = document.createElement('div');
    host.innerHTML = icaoMarkerHtml('KJFK', false);
    const live = { setIcon: vi.fn(), getElement: () => host };
    paintStationIcaoHover(live as unknown as L.Layer, 'KJFK', true);
    expect(live.setIcon).not.toHaveBeenCalled();
    const pill = host.querySelector<HTMLElement>('[data-testid="live-map-icao-chip"]');
    expect(pill?.style.background).toBe('rgb(15, 118, 110)');
    paintStationIcaoHover(live as unknown as L.Layer, 'KJFK', false);
    expect(pill?.style.background).toBe('rgb(17, 24, 39)');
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

  it('station drill-down popup re-centres by default and not when reopened after a repaint', () => {
    const element = document.createElement('div');
    Object.defineProperty(element, 'offsetHeight', { value: 300 });
    const popup = {
      update: vi.fn(),
      getLatLng: () => ({ lat: 1, lng: 2 }),
      getElement: () => element,
    };
    const layer = { ...layerStub, openPopup: vi.fn(), getPopup: vi.fn(() => popup) };
    const panBy = vi.fn();
    const panMap = {
      getSize: () => ({ x: 800, y: 600 }),
      latLngToContainerPoint: () => ({ x: 400, y: 450 }),
      panBy,
    } as unknown as L.Map;
    showStationDrilldownPopup(
      layer as unknown as L.Layer,
      cluster,
      [],
      panMap,
      vi.fn(),
    );
    expect(panBy).toHaveBeenCalledTimes(1);
    showStationDrilldownPopup(
      layer as unknown as L.Layer,
      cluster,
      [],
      panMap,
      vi.fn(),
      undefined,
      false,
    );
    expect(panBy).toHaveBeenCalledTimes(1);
    expect(layer.openPopup).toHaveBeenCalledTimes(2);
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

  it('station drill-down Close action closes the popup', () => {
    renderMock.mockClear();
    showStationDrilldownPopup(
      layerStub as unknown as L.Layer,
      cluster,
      [],
      map,
      vi.fn(),
      undefined,
    );
    const element = renderMock.mock.calls.at(-1)?.[0] as {
      props: { onClose: () => void };
    };
    element.props.onClose();
    expect(layerStub.closePopup).toHaveBeenCalled();
  });
});
