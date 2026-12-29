/**
 * World map layers and the report popup.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import L from 'leaflet';
import { boundsOf, LIVE_MAP_PRODUCTS, type LivePlace } from '@/utils/liveMap';
import { OSM_TILE_ATTRIBUTION, OSM_TILE_URL } from '@/utils/mapTileAttribution';
import { LiveWorldMap, StationPopup } from './LiveWorldMap';

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthDetail: vi.fn().mockResolvedValue({
    icao: 'KJFK',
    wmo_region: 'IV',
    record_count: 1,
    windows: { '6h': { overall_grade: 'A', overall_score: 90, tier1_dimensions: [] } },
  }),
  fetchStationHealthList: vi.fn().mockResolvedValue({
    window: '6h',
    computed_at: 'now',
    stations: [
      {
        icao: 'KJFK',
        overall_grade: 'F',
        overall_score: 5,
        products: [],
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'METAR availability',
            band: 'fail',
            numerator: 0,
            denominator: 6,
            source: 'x',
          },
        ],
      },
    ],
    summary: { station_count: 1, grade_counts: { F: 1 } },
  }),
}));

/**
 * Read a `<select>` option value, failing closed when the index is empty.
 *
 * @param select - Select element
 * @param index - Option index
 * @returns Option value
 * @example
 * selectOptionValue(select, 0);
 */
function selectOptionValue(select: HTMLSelectElement, index: number): string {
  const option = select.options.item(index);
  if (!option) {
    throw new Error(`expected option at index ${index}`);
  }
  return option.value;
}

/**
 * Wait until a polygon has been drawn.
 *
 * @example
 * const _ = true;
 */
/**
 * Legacy per-product layer UX (Product layers map mode).
 */
async function selectProductLayersMode(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('live-map-mode-annex3'));
  await waitFor(() => {
    expect(screen.getByTestId('live-map-annex3-products')).toBeInTheDocument();
  });
  const onZoom = map.on.mock.calls
    .filter((call) => call[0] === 'zoomend')
    .at(-1)?.[1] as (() => void) | undefined;
  act(() => {
    onZoom?.();
  });
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  });
  clicks.length = 0;
  hovers.length = 0;
  leaves.length = 0;
  keys.length = 0;
}

/**
 * Every handler the map layers registered for an event, including those that
 * {@link selectProductLayersMode} drew before it cleared the recorded lists.
 */
function handlersFor(event: string, since = 0): Array<() => void> {
  return marker.on.mock.calls
    .slice(since)
    .filter((call) => call[0] === event)
    .map((call) => call[1] as () => void);
}

/**
 * The click handler registered by the same layer as `hover`.
 */
function clickOfLayer(hover: (() => void) | undefined): (() => void) | undefined {
  const calls = marker.on.mock.calls;
  const at = calls.findIndex((call) => call[1] === hover);
  return calls.slice(at).find((call) => call[0] === 'click')?.[1] as
    | (() => void)
    | undefined;
}

async function paintedPolygon() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (vi.mocked(L.polygon).mock.calls.length > 0) {
      return;
    }
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });
  }
}

const clicks: Array<() => void> = [];
const hovers: Array<() => void> = [];
const leaves: Array<() => void> = [];
const keys: Array<
  (event: { originalEvent?: { key?: string; preventDefault?: () => void } }) => void
> = [];
const popupEl = document.createElement('div');
const mapPane = document.createElement('div');
const canvasUpdate = vi.fn();
const map = {
  setView: vi.fn(),
  flyTo: vi.fn(),
  flyToBounds: vi.fn(),
  remove: vi.fn(),
  on: vi.fn(),
  invalidateSize: vi.fn(),
  getZoom: vi.fn(() => 8),
  getSize: vi.fn(() => ({ x: 800, y: 600 })),
  getContainer: vi.fn(() => mapPane),
  panBy: vi.fn(),
  latLngToContainerPoint: vi.fn(() => ({ x: 600, y: 500 })),
  eachLayer: vi.fn((handler: (item: typeof marker) => void) => {
    handler({ closePopup: vi.fn() } as unknown as typeof marker);
    handler(marker);
  }),
  getBounds: () => ({
    getWest: () => -80,
    getSouth: () => 40,
    getEast: () => -70,
    getNorth: () => 41,
  }),
  options: {} as { renderer?: { _update: () => void } },
  _renderer: undefined as { _update: () => void } | undefined,
};
map.setView.mockReturnValue(map);

const marker = {
  setStyle: vi.fn(),
  setIcon: vi.fn(),
  addTo: vi.fn(),
  on: vi.fn((event: string, handler: () => void) => {
    if (event === 'click') {
      clicks.push(handler);
    }
    if (event === 'mouseover') {
      hovers.push(handler);
    }
    if (event === 'mouseout') {
      leaves.push(handler);
    }
    if (event === 'keydown') {
      keys.push(handler);
    }
  }),
  remove: vi.fn(),
  bindPopup: vi.fn((node: HTMLElement) => {
    let host = document.getElementById('live-map-popup-test-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'live-map-popup-test-host';
      document.body.append(host);
    }
    host.replaceChildren(node);
    return marker;
  }),
  openPopup: vi.fn(),
  closePopup: vi.fn(),
  getPopup: vi.fn(() => ({
    getElement: () => popupEl,
    getLatLng: () => ({ lat: 40.6, lng: -73.7 }),
    update: vi.fn(),
  })),
  getElement: vi.fn(() => document.createElement('div')),
};
marker.addTo.mockReturnValue(marker);

/**
 * One drawn layer the tests can tell apart from the others.
 *
 * @returns Layer whose events still land on the shared marker
 * @example
 * const _ = true;
 */
function mapLayer() {
  return {
    setStyle: marker.setStyle,
    setIcon: marker.setIcon,
    addTo() {
      return this;
    },
    on: marker.on,
    remove: marker.remove,
    bindPopup: marker.bindPopup,
    openPopup: marker.openPopup,
    closePopup: marker.closePopup,
    getPopup: marker.getPopup,
    getElement: marker.getElement,
  };
}

vi.mock('leaflet', () => ({
  default: {
    map: vi.fn(() => map),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    marker: vi.fn(() => mapLayer()),
    circleMarker: vi.fn(() => mapLayer()),
    divIcon: vi.fn(() => ({})),
    polygon: vi.fn(() => mapLayer()),
    polyline: vi.fn(() => mapLayer()),
    circle: vi.fn(() => mapLayer()),
    canvas: vi.fn(() => ({ _update: canvasUpdate, _map: map })),
    latLngBounds: vi.fn((points: unknown) => points),
    Polyline: { prototype: { _containsPoint: vi.fn(() => false) } },
  },
}));

vi.mock('leaflet/dist/leaflet.css', () => ({}));

const place: LivePlace = {
  place_key: 'KJFK',
  product: 'metar',
  latitude: 40.6,
  longitude: -73.7,
  geometry: { kind: 'point' },
  reports: [
    {
      observed_at: 'newest',
      tac: 'METAR KJFK 031200Z 18012KT',
      iwxxm: '<iwxxm/>',
      issues: ['Also noted.'],
    },
    {
      observed_at: 'older',
      tac: 'METAR KJFK 031100Z VRB03KT',
      iwxxm: null,
    },
  ],
};

const hazard: LivePlace = {
  place_key: 'sigmet-abc',
  product: 'sigmet',
  latitude: 40,
  longitude: -74,
  geometry: {
    kind: 'polygon',
    coordinates: [
      [40, -74],
      [41, -73],
      [40, -72],
    ],
  },
  reports: [
    {
      observed_at: 'hazard',
      tac: 'SIGMET',
      iwxxm: null,
      issues: ['Translation failed.'],
    },
  ],
};

describe('LiveWorldMap', () => {
  beforeEach(() => {
    vi.useRealTimers();
    map.getSize.mockReturnValue({ x: 800, y: 600 });
    map.getZoom.mockReturnValue(8);
    map.on.mockClear();
    marker.setStyle.mockClear();
    map._renderer = { _update: canvasUpdate };
    canvasUpdate.mockClear();
    vi.spyOn(window, 'setInterval').mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
    ) => {
      if (timeout === 60_000 && typeof handler === 'function') {
        handler();
      }
      return 0 as unknown as ReturnType<typeof setInterval>;
    }) as unknown as typeof setInterval);
    mapPane.replaceChildren();
    const stray = document.createElement('div');
    stray.className = 'leaflet-popup';
    const keep = document.createElement('div');
    keep.className = 'leaflet-popup';
    keep.append(popupEl);
    mapPane.append(stray, keep);
    marker.getElement.mockReset();
    marker.getElement.mockReturnValueOnce(null as unknown as HTMLDivElement);
    marker.getElement.mockReturnValue(document.createElement('div'));
  });

  afterEach(() => {
    vi.mocked(window.setInterval).mockRestore();
    vi.useRealTimers();
    cleanup();
    document.getElementById('live-map-popup-test-host')?.replaceChildren();
    clicks.length = 0;
    hovers.length = 0;
    map.panBy.mockClear();
    map.flyToBounds.mockClear();
    leaves.length = 0;
    keys.length = 0;
    map.getZoom.mockReturnValue(8);
    marker.getPopup.mockReset();
    marker.getPopup.mockReturnValue({
      getElement: () => popupEl,
      getLatLng: () => ({ lat: 40.6, lng: -73.7 }),
      update: vi.fn(),
    });
    marker.closePopup.mockClear();
    vi.mocked(L.polygon).mockClear();
    vi.mocked(L.polyline).mockClear();
    vi.mocked(L.circle).mockClear();
    vi.mocked(L.circleMarker).mockClear();
    vi.mocked(L.marker).mockClear();
    vi.mocked(L.tileLayer).mockClear();
    vi.unstubAllGlobals();
  });

  it('uses shared OSM tile attribution on the live world map (UX-2026-10-30-map-data-attribution)', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [] }),
      }),
    );
    render(<LiveWorldMap />);
    expect(L.tileLayer).toHaveBeenCalledWith(
      OSM_TILE_URL,
      expect.objectContaining({ attribution: OSM_TILE_ATTRIBUTION }),
    );
    expect(OSM_TILE_ATTRIBUTION).toMatch(/contributors/i);
    expect(OSM_TILE_ATTRIBUTION).toMatch(/Open Database License|\bODbL\b/i);
    expect(OSM_TILE_ATTRIBUTION).toContain('https://www.openstreetmap.org/copyright');
  });

  it('shows Aviation Weather Center report attribution near map status (UX-2026-11-02-cite-live-map-provider)', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [] }),
      }),
    );
    render(<LiveWorldMap />);
    const notice = screen.getByTestId('live-map-notice');
    expect(notice).toHaveTextContent('Aviation Weather Center');
    expect(notice).toBeVisible();
    expect(notice.className.split(/\s+/)).not.toContain('sr-only');
    expect(screen.getByTestId('live-map-status')).toBeInTheDocument();
  });

  it('does not render the Live evaluation table on Live map (SPEC-3 / FR-047 host)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/live-map/eval')) {
          return {
            ok: true,
            json: async () => ({
              computed_at: '2026-11-24T20:00:00Z',
              window_hours: 24,
              products: ['metar'],
              partial_decode_count: 1,
              lint_count: 2,
              top_lint_codes: [{ code: 'MISSING_VIS', count: 2 }],
              convert_failure_count: 0,
              iwxxm_validation: { pass: 3, fail: 0, skip: 1 },
              failure_locations: [],
            }),
          };
        }
        return { ok: true, json: async () => ({ places: [] }) };
      }),
    );
    render(<LiveWorldMap />);
    await waitFor(() => {
      expect(screen.getByTestId('live-map-status')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('live-map-eval-table')).toBeNull();
    expect(screen.queryByText('Live evaluation')).toBeNull();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some((call) => String(call[0]).includes('/live-map/eval')),
    ).toBe(false);
  });

  it('reads bounds from the map', () => {
    expect(boundsOf(map as never)).toEqual({
      west: -80,
      south: 40,
      east: -70,
      north: 41,
    });
  });

  it(
    'loads every layer, draws a polygon, and opens stored text — stations drilldown smoke',
    { timeout: 60_000 },
    async () => {
      const user = userEvent.setup();
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async (url: string) => {
          const target = new URL(String(url), 'http://localhost');
          const products = target.searchParams.get('products') ?? '';
          if (products === '') {
            return { ok: true, json: async () => ({ places: [] }) };
          }
          if (!products.includes('metar')) {
            throw new DOMException('aborted', 'AbortError');
          }
          return {
            ok: true,
            json: async () => ({
              places: [
                place,
                hazard,
                {
                  place_key: 'ZZZZ',
                  product: 'metar',
                  latitude: 10,
                  longitude: 20,
                  geometry: { kind: 'point' },
                  reports: [
                    {
                      observed_at: 'z',
                      tac: 'METAR ZZZZ',
                      iwxxm: null,
                      issues: [],
                    },
                  ],
                },
                {
                  place_key: 'line-1',
                  product: 'airmet',
                  latitude: 11,
                  longitude: 21,
                  geometry: {
                    kind: 'line',
                    coordinates: [
                      [1, 2],
                      [3, 4],
                    ],
                  },
                  reports: [
                    {
                      observed_at: 'line',
                      tac: 'AIRMET LINE',
                      iwxxm: null,
                      issues: [],
                    },
                  ],
                },
                {
                  place_key: 'BARE',
                  product: 'speci',
                  latitude: 1,
                  longitude: 2,
                  reports: [
                    {
                      observed_at: 'bare',
                      tac: 'SPECI BARE',
                      iwxxm: null,
                      issues: [],
                    },
                  ],
                },
                {
                  place_key: 'empty-1',
                  product: 'metar',
                  latitude: 3,
                  longitude: 4,
                  reports: [],
                },
                {
                  place_key: 'circle-1',
                  product: 'airmet',
                  latitude: 12,
                  longitude: 22,
                  geometry: { kind: 'circle', radius_m: 5000 },
                  reports: [
                    {
                      observed_at: 'circle',
                      tac: 'AIRMET CIRCLE',
                      iwxxm: null,
                      issues: [],
                    },
                  ],
                },
                {
                  place_key: 'EGLL',
                  product: 'taf',
                  latitude: 51.5,
                  longitude: -0.45,
                  geometry: { kind: 'point' },
                  reports: [
                    {
                      observed_at: 'egll',
                      tac: 'TAF EGLL',
                      iwxxm: null,
                      issues: [],
                    },
                  ],
                },
              ],
            }),
          };
        }),
      );
      const onOpenPlace = vi.fn();
      render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
      expect(screen.getByTestId('live-map-beta')).toHaveTextContent('Beta');
      expect(screen.getByTestId('live-map-mode-stations')).toBeChecked();
      await paintedPolygon();
      expect(L.polygon).toHaveBeenCalled();
      expect(L.polyline).toHaveBeenCalled();
      expect(L.circle).toHaveBeenCalled();
      expect(L.marker).toHaveBeenCalled();
      expect(L.canvas).toHaveBeenCalledWith({ tolerance: 0 });
      const pointLayer = vi.mocked(L.marker).mock.results.at(-1)?.value as {
        _clickTolerance: () => number;
      };
      expect(pointLayer._clickTolerance()).toBe(6);
      const lineLayer = vi.mocked(L.polyline).mock.results.at(-1)?.value as {
        _clickTolerance: () => number;
      };
      expect(lineLayer._clickTolerance()).toBe(12);
      const polygonLayer = vi.mocked(L.polygon).mock.results.at(-1)?.value as {
        _clickTolerance: () => number;
        _containsPoint: (point: L.Point) => boolean;
      };
      expect(polygonLayer._clickTolerance()).toBe(12);
      polygonLayer._containsPoint({ x: 1, y: 2 } as L.Point);
      const stroke = L.Polyline.prototype as unknown as {
        _containsPoint: ReturnType<typeof vi.fn>;
      };
      expect(stroke._containsPoint).toHaveBeenCalledWith({ x: 1, y: 2 }, true);
      const circleLayer = vi.mocked(L.circle).mock.results.at(-1)?.value as {
        _point?: L.Point;
        _radius?: number;
        _containsPoint: (point: L.Point) => boolean;
      };
      circleLayer._radius = 10;
      expect(circleLayer._containsPoint({ distanceTo: () => 0 } as never)).toBe(false);
      circleLayer._point = { x: 0, y: 0 } as L.Point;
      circleLayer._radius = undefined;
      expect(circleLayer._containsPoint({ distanceTo: () => 0 } as never)).toBe(false);
      circleLayer._radius = 10;
      expect(circleLayer._containsPoint({ distanceTo: () => 10 } as never)).toBe(true);
      expect(circleLayer._containsPoint({ distanceTo: () => 40 } as never)).toBe(false);
      expect(L.divIcon).toHaveBeenCalledWith(
        expect.objectContaining({
          className: expect.stringContaining('live-map-icao-marker'),
        }),
      );
      expect(canvasUpdate).toHaveBeenCalled();
      await waitFor(() => expect(clicks.length).toBeGreaterThan(0));
      act(() => {
        clicks.at(-1)?.();
      });
      expect(screen.getByTestId('live-map-notice')).toHaveTextContent(
        'not validated for operational use',
      );
      await waitFor(() => {
        expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
      });
      expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument();
      expect(onOpenPlace).not.toHaveBeenCalled();
      expect(map.panBy).toHaveBeenCalledWith([200, 200], { animate: true });
      expect(map.flyToBounds).not.toHaveBeenCalled();
      expect(map.invalidateSize).toHaveBeenCalled();
      await waitFor(() => expect(hovers.length).toBeGreaterThan(1));
      act(() => {
        hovers[1]?.();
      });
      expect(screen.getByTestId('live-map-station')).toHaveTextContent('Area');
      expect(screen.getByTestId('live-map-issued')).toHaveTextContent('hazard');
      expect(onOpenPlace).not.toHaveBeenCalled();
      // Areas are drawn before station markers, so take the hazard's own click.
      act(() => {
        clickOfLayer(hovers[1])?.();
      });
      expect(onOpenPlace).toHaveBeenCalledWith(hazard);
      act(() => {
        clicks[2]?.();
      });
      await selectProductLayersMode(user);
      for (const product of LIVE_MAP_PRODUCTS) {
        await user.click(screen.getByTestId(`layer-${product}`));
      }
      await user.click(screen.getByTestId('layer-metar'));
      await user.selectOptions(screen.getByTestId('live-map-country'), 'United States');
      await user.selectOptions(screen.getByTestId('live-map-region'), 'Europe');
      await user.selectOptions(screen.getByTestId('live-map-time'), '1h');
      await user.click(screen.getByTestId('phenomenon-ifr'));
      await user.click(screen.getByTestId('phenomenon-ifr'));
      expect(screen.queryByTestId('live-map-error')).not.toBeInTheDocument();
      act(() => {
        clicks[5]?.();
      });
      const opened = onOpenPlace.mock.calls.length;
      act(() => {
        clicks[5]?.();
      });
      expect(onOpenPlace).toHaveBeenCalledTimes(opened);
      marker.getPopup.mockReturnValueOnce(undefined as never);
      act(() => {
        clicks[0]?.();
      });
      const preventDefault = vi.fn();
      act(() => {
        keys[0]?.({ originalEvent: { key: 'Enter', preventDefault } });
        keys[0]?.({ originalEvent: { key: ' ', preventDefault } });
        keys[0]?.({ originalEvent: { key: 'x', preventDefault } });
        keys[0]?.({});
      });
      expect(preventDefault).toHaveBeenCalled();
    },
  );

  it('draws route polygons at world zoom and opens the report', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place, hazard] }),
      }),
    );
    render(<LiveWorldMap />);
    await selectProductLayersMode(user);
    await paintedPolygon();
    expect(L.polygon).toHaveBeenCalled();
    expect(L.circleMarker).toHaveBeenCalled();
    expect(screen.getByTestId('live-map-canvas').className).toContain('rounded-2xl');
    expect(screen.getByTestId('live-map-canvas').className).toContain('min-h-[24rem]');
    const routeHovers = handlersFor('mouseover');
    expect(routeHovers.length).toBeGreaterThan(0);
    act(() => {
      routeHovers.at(-1)?.();
    });
    expect(screen.getByTestId('live-map-product')).toHaveTextContent('SIGMET');
    expect(screen.getByTestId('live-map-tac-toggle')).toBeInTheDocument();
    // The card opens on hover and centerPopup pans it to the middle; no zoom.
    expect(map.flyToBounds).not.toHaveBeenCalled();
    expect(map.panBy).toHaveBeenCalled();
  });

  it('shows the station and the TAC without a decode pane', async () => {
    const user = userEvent.setup();
    render(<StationPopup place={place} />);
    expect(screen.getByTestId('live-map-station')).toHaveTextContent('KJFK');
    expect(screen.getByTestId('live-map-product')).toHaveTextContent('METAR');
    expect(screen.queryByTestId('live-map-tac')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-tac-toggle'));
    expect(screen.getByTestId('live-map-tac')).toHaveTextContent('18012KT');
    expect(screen.queryByTestId('live-map-decode')).not.toBeInTheDocument();
  });

  it('compacts the station card: issue-time select, collapsed TAC, send to converter (UX-2026-11-02)', async () => {
    const user = userEvent.setup();
    const onLoad = vi.fn();
    const tafPlace: LivePlace = {
      place_key: 'EFKS',
      product: 'taf',
      latitude: 64.3,
      longitude: 27.0,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-11-02T11:35:00Z',
          tac: 'TAF EFKS 021135Z 0212/0218 24006KT 9999',
        },
        {
          observed_at: '2026-11-02T05:00:00Z',
          tac: 'TAF EFKS 020500Z 0206/0212 18004KT CAVOK',
        },
      ],
    };
    render(<StationPopup place={tafPlace} onLoad={onLoad} />);
    expect(screen.getByTestId('live-map-product')).toHaveTextContent('TAF');
    expect(screen.getByTestId('live-map-station')).toHaveTextContent('EFKS');
    expect(screen.queryByTestId('live-map-newer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-map-earlier')).not.toBeInTheDocument();
    const issueSelect = screen.getByTestId('live-map-issue-time');
    expect(issueSelect.tagName).toBe('SELECT');
    expect(screen.queryByTestId('live-map-tac')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-map-send-to-converter')).toHaveTextContent(
      'Send to converter',
    );
    await user.selectOptions(issueSelect, '1');
    await user.click(screen.getByTestId('live-map-tac-toggle'));
    expect(screen.getByTestId('live-map-tac')).toHaveTextContent('020500Z');
    await user.click(screen.getByTestId('live-map-send-to-converter'));
    expect(onLoad).toHaveBeenCalledWith('TAF EFKS 020500Z 0206/0212 18004KT CAVOK');
  });

  it('renders nothing when a station has no reports', () => {
    render(
      <StationPopup
        place={{
          place_key: 'EMPTY',
          product: 'metar',
          latitude: 1,
          longitude: 2,
          reports: [],
        }}
      />,
    );
    expect(screen.queryByTestId('live-map-detail')).not.toBeInTheDocument();
  });

  it('opens area hazards on click in stations mode', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [hazard] }),
      }),
    );
    const onOpenPlace = vi.fn();
    render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
    await waitFor(() => expect(hovers.length).toBeGreaterThan(0));
    act(() => {
      hovers[0]?.();
    });
    act(() => {
      clicks[0]?.();
    });
    expect(onOpenPlace).toHaveBeenCalledWith(
      expect.objectContaining({ place_key: 'sigmet-abc' }),
    );
  });

  it('filters by country and region using airport metadata', async () => {
    const egll: LivePlace = {
      place_key: 'EGLL',
      product: 'metar',
      latitude: 51.5,
      longitude: -0.45,
      reports: [{ observed_at: 't', tac: 'METAR EGLL' }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place, egll] }),
      }),
    );
    const user = userEvent.setup();
    render(<LiveWorldMap />);
    await waitFor(() => screen.getByTestId('live-map-country'));
    await user.selectOptions(screen.getByTestId('live-map-country'), 'United States');
    await user.selectOptions(screen.getByTestId('live-map-region'), 'Europe');
    expect(screen.getByTestId('live-map-status')).toBeInTheDocument();
  });

  it('station click opens drill-down without focus', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place] }),
      }),
    );
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBeGreaterThan(0));
    act(() => {
      clicks[0]?.();
    });
    expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
  });

  it('click without hover opens area hazard popup', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [hazard] }),
      }),
    );
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBeGreaterThan(0));
    act(() => {
      clicks[0]?.();
    });
    expect(screen.getByTestId('live-map-card')).toBeInTheDocument();
  });

  it('opens station drill-down on marker keydown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place] }),
      }),
    );
    render(<LiveWorldMap focusStation="KJFK" />);
    await waitFor(() => expect(keys.length).toBeGreaterThan(0));
    act(() => {
      keys[0]?.({ originalEvent: { key: 'Enter', preventDefault: vi.fn() } });
    });
    expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
  });

  it('ignores aborted live-map fetch on unmount', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        const signal = init?.signal;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      }),
    );
    const view = render(<LiveWorldMap />);
    view.unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('live-world-map')).not.toBeInTheDocument();
  });

  it('surfaces live-map fetch failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<LiveWorldMap />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-error')).toBeInTheDocument(),
    );
  });

  it('paints ICAO hover and sends drill-down TAC to converter', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place, { ...place, product: 'taf' }] }),
      }),
    );
    const onOpenPlace = vi.fn();
    const user = userEvent.setup();
    render(<LiveWorldMap focusStation="KJFK" onOpenPlace={onOpenPlace} />);
    await waitFor(() => expect(hovers.length).toBeGreaterThan(0));
    act(() => {
      hovers[0]?.();
    });
    expect(marker.setIcon).toHaveBeenCalled();
    act(() => {
      leaves[0]?.();
    });
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar-send')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-drill-metar-send'));
    expect(onOpenPlace).toHaveBeenCalled();
  });

  it('moves the map to a searched station and skips an unknown one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place, { ...place, product: 'taf' }] }),
      }),
    );
    const onOpenPlace = vi.fn();
    const view = render(<LiveWorldMap focusStation="KJFK" onOpenPlace={onOpenPlace} />);
    await waitFor(() => expect(map.flyTo).toHaveBeenCalledWith([40.6, -73.7], 8));
    expect(screen.getByTestId('live-map-station-drilldown')).toHaveTextContent('KJFK');
    expect(onOpenPlace).not.toHaveBeenCalled();
    map.flyTo.mockClear();
    view.rerender(<LiveWorldMap focusStation="NONE" />);
    expect(map.flyTo).not.toHaveBeenCalled();
    // Clear focus (empty), then set KJFK again — one new fly is allowed.
    view.rerender(<LiveWorldMap focusStation="" />);
    view.rerender(<LiveWorldMap focusStation="KJFK" onOpenPlace={onOpenPlace} />);
    await waitFor(() => expect(map.flyTo).toHaveBeenCalledWith([40.6, -73.7], 8));
  });

  it('does not re-fly to the same focus station when places refresh (HF-live-map-auto-zoom-trap)', async () => {
    // Disable the suite's immediate 60s refresh so only the layer toggle refetches.
    vi.mocked(window.setInterval).mockImplementation(
      (() => 0) as unknown as typeof setInterval,
    );
    let placePayload: LivePlace[] = [place];
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      json: async () => ({ places: placePayload }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<LiveWorldMap focusStation="KJFK" />);
    await waitFor(() => expect(map.flyTo).toHaveBeenCalledWith([40.6, -73.7], 8));
    await selectProductLayersMode(user);
    const fliesAfterFocus = map.flyTo.mock.calls.length;
    const callsAfterFocus = fetchMock.mock.calls.length;
    placePayload = [
      place,
      {
        ...place,
        product: 'taf',
        reports: [
          {
            observed_at: 'taf',
            tac: 'TAF KJFK 010000Z',
            iwxxm: null,
          },
        ],
      },
    ];
    // Flip a layer to force a places refetch without changing focusStation.
    await user.click(screen.getByTestId('layer-speci'));
    await waitFor(() =>
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterFocus),
    );
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 30);
      });
    });
    expect(map.flyTo.mock.calls.length).toBe(fliesAfterFocus);
  });

  it('opens the card on hover and loads the earlier copy from the card', async () => {
    const user = userEvent.setup();
    map.getSize.mockReturnValue({ x: 400, y: 600 });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [place, hazard] }),
      }),
    );
    const onOpenPlace = vi.fn();
    render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
    await selectProductLayersMode(user);
    await waitFor(() => expect(L.circleMarker).toHaveBeenCalled());
    // Stations-mode markers register popupclose; the product layers come after.
    const stationsDrawn =
      marker.on.mock.calls.map((call) => call[0]).lastIndexOf('popupclose') + 1;
    const cardHovers = handlersFor('mouseover', stationsDrawn);
    const cardKeys = handlersFor('keydown', stationsDrawn);
    // The hazard area is drawn first, then the KJFK station point.
    expect(cardHovers.length).toBeGreaterThan(1);
    act(() => {
      cardHovers[1]?.();
    });
    act(() => {
      cardHovers[1]?.();
    });
    expect(screen.getByTestId('live-map-card')).toHaveAttribute('data-layout', 'stack');
    expect(screen.getByTestId('live-map-product')).toHaveTextContent('METAR');
    expect(screen.getByTestId('live-map-cluster-pick')).toBeInTheDocument();
    expect(onOpenPlace).not.toHaveBeenCalled();
    const pickOne = screen.getByTestId('live-map-cluster-pick') as HTMLSelectElement;
    await user.selectOptions(pickOne, selectOptionValue(pickOne, 1));
    await user.click(screen.getByTestId('live-map-tac-toggle'));
    expect(screen.getByTestId('live-map-tac')).toHaveTextContent('VRB03KT');
    expect(onOpenPlace).not.toHaveBeenCalled();
    const pickTwo = screen.getByTestId('live-map-cluster-pick') as HTMLSelectElement;
    await user.selectOptions(pickTwo, selectOptionValue(pickTwo, 0));
    expect(screen.getByTestId('live-map-tac')).toHaveTextContent('18012KT');
    const pickThree = screen.getByTestId('live-map-cluster-pick') as HTMLSelectElement;
    await user.selectOptions(pickThree, selectOptionValue(pickThree, 1));
    await user.click(screen.getByTestId('live-map-send-to-converter'));
    expect(onOpenPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        reports: [
          expect.objectContaining({ tac: 'METAR KJFK 031100Z VRB03KT' }),
          expect.objectContaining({ tac: 'METAR KJFK 031200Z 18012KT' }),
        ],
      }),
    );
    const preventDefault = vi.fn();
    act(() => {
      (cardKeys[0] as unknown as (typeof keys)[number])?.({
        originalEvent: { key: 'Enter', preventDefault },
      });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(screen.getByTestId('live-map-station')).toHaveTextContent('Area');
    expect(onOpenPlace).toHaveBeenCalledTimes(1);
  });

  it('clusters same-station products into one point with a count chip', async () => {
    // The TAF names days 13 and 14, so the Active reports default follows the clock.
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-20T18:30:00Z'));
    const observedAt = '2026-11-20T18:00:00Z';
    const stationMetar: LivePlace = {
      ...place,
      reports: place.reports.map((report) => ({
        ...report,
        observed_at: observedAt,
      })),
    };
    const stationTaf: LivePlace = {
      ...place,
      product: 'taf',
      reports: [{ observed_at: observedAt, tac: 'TAF KJFK 1312/1412 18010KT' }],
    };
    const areaHazard: LivePlace = {
      ...hazard,
      reports: hazard.reports.map((report) => ({
        ...report,
        observed_at: observedAt,
      })),
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          places: [stationMetar, stationTaf, areaHazard],
        }),
      }),
    );
    const onOpenPlace = vi.fn();
    vi.mocked(L.divIcon).mockClear();
    vi.mocked(L.circleMarker).mockClear();
    map.getZoom.mockReturnValue(2);
    const clusterSetupUser = userEvent.setup();
    render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
    await selectProductLayersMode(clusterSetupUser);
    expect(await screen.findByTestId('live-world-map')).toBeInTheDocument();
    // Active reports may default on when a TAF validity window is present —
    // turn it off so the cluster paint path stays product-layer only.
    const activeToggle = await screen.findByTestId('live-map-filter-active-reports');
    if (activeToggle.getAttribute('aria-checked') === 'true') {
      await userEvent.click(activeToggle);
    }
    await waitFor(() => expect(L.circleMarker).toHaveBeenCalled(), {
      timeout: 15_000,
    });
    expect(map.getZoom()).toBe(2);
    expect(L.divIcon).not.toHaveBeenCalled();
    map.getZoom.mockReturnValue(8);
    const onZoom = map.on.mock.calls
      .filter((call) => call[0] === 'zoomend')
      .at(-1)?.[1] as (() => void) | undefined;
    act(() => {
      onZoom?.();
    });
    await waitFor(() => expect(L.divIcon).toHaveBeenCalled(), {
      timeout: 15_000,
    });
    expect(L.circleMarker).toHaveBeenCalledWith(
      [40.6, -73.7],
      expect.objectContaining({ fillOpacity: 1, radius: 6 }),
    );
    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: expect.stringContaining('live-map-cluster-chip'),
        html: expect.stringContaining('3'),
      }),
    );
    act(() => {
      hovers[0]?.();
    });
    expect(marker.setStyle).toHaveBeenCalledWith(
      expect.objectContaining({ weight: 4 }),
    );
    act(() => {
      leaves[0]?.();
    });
    expect(marker.setStyle).toHaveBeenCalledWith(
      expect.objectContaining({ weight: 2 }),
    );
    act(() => {
      hovers[0]?.();
    });
    const clusterUser = userEvent.setup();
    const clusterPick = screen.getByTestId(
      'live-map-cluster-pick',
    ) as HTMLSelectElement;
    const tafOption = [...clusterPick.options].find((option) =>
      option.textContent?.includes('TAF'),
    );
    if (!tafOption) {
      throw new Error('expected a TAF cluster option');
    }
    await clusterUser.selectOptions(clusterPick, tafOption.value);
    await clusterUser.click(screen.getByTestId('live-map-send-to-converter'));
    expect(onOpenPlace).toHaveBeenCalledWith(
      expect.objectContaining({ product: 'taf' }),
    );
    act(() => {
      hovers[1]?.();
    });
    act(() => {
      leaves[1]?.();
    });
    expect(screen.getByTestId('live-map-station')).toHaveTextContent('Area');
  });

  it('draws markers and alert polygons on wrapped world copies', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          places: [
            {
              place_key: 'KJFK',
              product: 'metar',
              latitude: 40.6,
              longitude: -73.7,
              geometry: { kind: 'point' },
              reports: [{ observed_at: 'now', tac: 'METAR KJFK', iwxxm: null }],
            },
            hazard,
          ],
        }),
      }),
    );
    render(<LiveWorldMap />);
    await selectProductLayersMode(user);
    await paintedPolygon();
    expect(L.circleMarker).toHaveBeenCalledWith([40.6, -73.7], expect.anything());
    expect(L.circleMarker).toHaveBeenCalledWith([40.6, 286.3], expect.anything());
    expect(L.circleMarker).toHaveBeenCalledWith([40.6, -433.7], expect.anything());
    expect(L.polygon).toHaveBeenCalledWith(
      [
        [40, -74],
        [41, -73],
        [40, -72],
      ],
      expect.anything(),
    );
    expect(L.polygon).toHaveBeenCalledWith(
      [
        [40, 286],
        [41, 287],
        [40, 288],
      ],
      expect.anything(),
    );
    expect(L.polygon).toHaveBeenCalledWith(
      [
        [40, -434],
        [41, -433],
        [40, -432],
      ],
      expect.anything(),
    );
  });

  it('shows an error when the cache cannot be read', async () => {
    vi.mocked(L.canvas).mockReturnValueOnce({ _update: canvasUpdate } as never);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    render(<LiveWorldMap />);
    expect(await screen.findByTestId('live-map-error')).toBeInTheDocument();
  });

  it('paints TAC precip overlays and opens a rainy station from the map', async () => {
    const user = userEvent.setup();
    const onOpenPlace = vi.fn();
    // Keep wall-clock near fixture stamps so the default Last-* time window
    // still includes these reports (CI can run days after the fixture date).
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-13T18:30:00Z'));
    const observedAt = '2026-11-13T18:00:00Z';
    const rainy: LivePlace = {
      place_key: 'KJFK',
      product: 'metar',
      latitude: 40.6,
      longitude: -73.7,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: observedAt,
          tac: 'METAR KJFK 231851Z 20015G25KT 3SM -RA BR BKN012 12/11 A2998=',
          iwxxm: null,
        },
      ],
    };
    const clear: LivePlace = {
      place_key: 'KBOS',
      product: 'metar',
      latitude: 42.3,
      longitude: -71.0,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: observedAt,
          tac: 'METAR KBOS 231851Z 18012KT 10SM FEW040 15/07 A3005=',
          iwxxm: null,
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [rainy, clear] }),
      }),
    );
    vi.mocked(L.divIcon).mockClear();
    vi.mocked(L.marker).mockClear();
    render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
    expect(await screen.findByTestId('live-map-mode-group')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-stations-area-layers')).toBeInTheDocument();
    expect(screen.queryByTestId('live-map-annex3-products')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tac-overlay-precip')).not.toBeInTheDocument();
    await selectProductLayersMode(user);
    await user.click(screen.getByTestId('live-map-mode-overlays'));
    expect(await screen.findByTestId('tac-overlay-precip')).toBeInTheDocument();
    const scale = screen.getByTestId('live-map-overlay-scale-slider');
    fireEvent.change(scale, { target: { value: '1.5' } });
    expect(scale).toHaveValue('1.5');
    expect(screen.queryByTestId('live-map-tac-overlay-empty')).not.toBeInTheDocument();
    vi.mocked(L.divIcon).mockClear();
    await user.click(screen.getByTestId('tac-overlay-precip'));
    await waitFor(() => {
      expect(screen.getByTestId('tac-overlay-precip')).toBeChecked();
    });
    // Re-paint after overlay toggle (same path as zoomend redraw).
    const onZoom = map.on.mock.calls
      .filter((call) => call[0] === 'zoomend')
      .at(-1)?.[1] as (() => void) | undefined;
    act(() => {
      onZoom?.();
    });
    await waitFor(() => {
      expect(L.divIcon).toHaveBeenCalledWith(
        expect.objectContaining({
          className: expect.stringContaining('live-map-tac-overlay'),
        }),
      );
    });
    expect(L.marker).toHaveBeenCalled();
    expect(screen.queryByTestId('live-map-tac-overlay-empty')).not.toBeInTheDocument();
    const preventDefault = vi.fn();
    await waitFor(() => expect(keys.length).toBeGreaterThan(0));
    await waitFor(() => expect(hovers.length).toBeGreaterThan(0));
    act(() => {
      hovers[0]?.();
    });
    act(() => {
      keys[0]?.({ originalEvent: { key: 'Enter', preventDefault } });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(await screen.findByTestId('live-map-station')).toHaveTextContent('KJFK');
    act(() => {
      keys[0]?.({ originalEvent: { key: 'Enter', preventDefault } });
    });
    await user.click(screen.getByTestId('live-map-send-to-converter'));
    expect(onOpenPlace).toHaveBeenCalledWith(
      expect.objectContaining({ place_key: 'KJFK' }),
    );
    await user.click(screen.getByTestId('tac-overlay-precip'));
    await waitFor(() => {
      expect(screen.getByTestId('tac-overlay-precip')).not.toBeChecked();
    });
    vi.mocked(L.divIcon).mockClear();
    vi.mocked(L.circleMarker).mockClear();
    await user.click(screen.getByTestId('tac-overlay-windVector'));
    await user.click(screen.getByTestId('tac-overlay-windIntensity'));
    await waitFor(() => {
      expect(L.divIcon).toHaveBeenCalled();
      expect(L.circleMarker).toHaveBeenCalled();
    });
    await user.click(screen.getByTestId('live-map-mode-temperatures'));
    expect(screen.getByTestId('live-map-temp-unit-group')).toBeInTheDocument();
    expect(screen.queryByTestId('tac-overlay-precip')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-temp-unit-F'));
    await waitFor(() => {
      expect(screen.getByTestId('live-map-temp-unit-F')).toBeChecked();
    });
    expect(screen.getByTestId('live-map-time')).toHaveValue('latest');
  });

  it('shows empty precip overlay when parseable stamps fall outside the window', async () => {
    const user = userEvent.setup();
    // Wall-clock far after the fixture date → default latest (1h) drops places.
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-20T18:30:00Z'));
    const staleRain: LivePlace = {
      place_key: 'KJFK',
      product: 'metar',
      latitude: 40.6,
      longitude: -73.7,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-11-13T18:00:00Z',
          tac: 'METAR KJFK 231851Z 20015G25KT 3SM -RA BR BKN012 12/11 A2998=',
          iwxxm: null,
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [staleRain] }),
      }),
    );
    render(<LiveWorldMap />);
    await user.click(await screen.findByTestId('live-map-mode-overlays'));
    expect(await screen.findByTestId('tac-overlay-precip')).toBeInTheDocument();
    await user.click(screen.getByTestId('tac-overlay-precip'));
    await waitFor(() => {
      expect(screen.getByTestId('tac-overlay-precip')).toBeChecked();
    });
    expect(await screen.findByTestId('live-map-tac-overlay-empty')).toBeInTheDocument();
  });

  it('keeps precip empty when in-window TAC has no precip codes', async () => {
    const user = userEvent.setup();
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-13T18:30:00Z'));
    const clearOnly: LivePlace = {
      place_key: 'KBOS',
      product: 'metar',
      latitude: 42.3,
      longitude: -71.0,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-11-13T18:00:00Z',
          tac: 'METAR KBOS 231851Z 18012KT 10SM FEW040 15/07 A3005=',
          iwxxm: null,
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [clearOnly] }),
      }),
    );
    render(<LiveWorldMap />);
    await user.click(await screen.findByTestId('live-map-mode-overlays'));
    await user.click(await screen.findByTestId('tac-overlay-precip'));
    await waitFor(() => {
      expect(screen.getByTestId('tac-overlay-precip')).toBeChecked();
    });
    expect(await screen.findByTestId('live-map-tac-overlay-empty')).toBeInTheDocument();
  });

  it('paints precip when observed_at is unreadable (skips issue window)', async () => {
    const user = userEvent.setup();
    // Real wall-clock; non-parseable stamp stays in the filter.
    const rainy: LivePlace = {
      place_key: 'KJFK',
      product: 'metar',
      latitude: 40.6,
      longitude: -73.7,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: 'rainy-now',
          tac: 'METAR KJFK 231851Z 20015G25KT 3SM -RA BR BKN012 12/11 A2998=',
          iwxxm: null,
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [rainy] }),
      }),
    );
    vi.mocked(L.divIcon).mockClear();
    render(<LiveWorldMap />);
    await user.click(await screen.findByTestId('live-map-mode-overlays'));
    await user.click(await screen.findByTestId('tac-overlay-precip'));
    await waitFor(() => {
      expect(screen.getByTestId('tac-overlay-precip')).toBeChecked();
    });
    const onZoom = map.on.mock.calls
      .filter((call) => call[0] === 'zoomend')
      .at(-1)?.[1] as (() => void) | undefined;
    act(() => {
      onZoom?.();
    });
    await waitFor(() => {
      expect(L.divIcon).toHaveBeenCalledWith(
        expect.objectContaining({
          className: expect.stringContaining('live-map-tac-overlay'),
        }),
      );
    });
    expect(screen.queryByTestId('live-map-tac-overlay-empty')).not.toBeInTheDocument();
  });

  it('opens an empty-report area without a card and loads on area keydown', async () => {
    const emptyArea: LivePlace = {
      place_key: 'sigmet-empty',
      product: 'sigmet',
      latitude: 40,
      longitude: -74,
      geometry: {
        kind: 'polygon',
        coordinates: [
          [40, -74],
          [41, -73],
          [40, -72],
        ],
      },
      reports: [],
    };
    const filledArea: LivePlace = {
      ...hazard,
      place_key: 'sigmet-filled',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [emptyArea, filledArea] }),
      }),
    );
    const onOpenPlace = vi.fn();
    render(<LiveWorldMap onOpenPlace={onOpenPlace} />);
    await paintedPolygon();
    await waitFor(() => expect(keys.length).toBeGreaterThan(0));
    act(() => {
      hovers[0]?.();
    });
    expect(screen.queryByTestId('live-map-card')).not.toBeInTheDocument();
    act(() => {
      leaves[0]?.();
    });
    act(() => {
      hovers[1]?.();
    });
    expect(await screen.findByTestId('live-map-station')).toHaveTextContent('Area');
    act(() => {
      hovers[1]?.();
    });
    const preventDefault = vi.fn();
    act(() => {
      keys[1]?.({ originalEvent: { key: 'Enter', preventDefault } });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(onOpenPlace).toHaveBeenCalled();
  });

  it('Active reports switch filters and shows empty copy', async () => {
    const user = userEvent.setup();
    const expiredTaf: LivePlace = {
      place_key: 'KJFK',
      product: 'taf',
      latitude: 40.6,
      longitude: -73.7,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-11-13T12:00:00Z',
          tac: 'TAF KJFK 131200Z 1312/1412 18010KT',
          valid_from: '2026-11-13T12:00:00Z',
          valid_to: '2026-11-13T14:00:00Z',
        },
      ],
    };
    const metar: LivePlace = {
      place_key: 'KBOS',
      product: 'metar',
      latitude: 42.3,
      longitude: -71.0,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: '2026-11-13T14:51:00Z',
          tac: 'METAR KBOS 131451Z 18010KT=',
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ places: [expiredTaf, metar] }),
      }),
    );
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-11-13T15:00:00Z'));
    const { LIVE_MAP_ACTIVE_EMPTY } = await import('@/utils/liveMapValidity');
    render(<LiveWorldMap />);
    const toggle = await screen.findByTestId('live-map-filter-active-reports');
    expect(toggle).toHaveAttribute('role', 'switch');
    expect(toggle).toHaveAttribute('aria-label', 'Active reports');
    // Default ON when validity fields exist; expired + METAR-without-validity → empty
    await waitFor(() => expect(toggle).toBeChecked());
    await waitFor(() => {
      expect(screen.getByTestId('live-map-status')).toHaveTextContent(
        LIVE_MAP_ACTIVE_EMPTY,
      );
    });
    await user.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    await user.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    await waitFor(() => {
      expect(screen.getByTestId('live-map-status')).toHaveTextContent(
        LIVE_MAP_ACTIVE_EMPTY,
      );
    });
    nowSpy.mockRestore();
  });

  it('validation: annex3 with every layer off clears error banner', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network'));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const { LIVE_MAP_LAYERS_OFF } = await import('@/utils/liveMapCopy');
    render(<LiveWorldMap />);
    await selectProductLayersMode(user);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('live-map-error')).toBeInTheDocument(),
    );
    for (const product of LIVE_MAP_PRODUCTS) {
      const layer = screen.getByTestId(`layer-${product}`) as HTMLInputElement;
      if (layer.checked) {
        await user.click(layer);
      }
    }
    await waitFor(() =>
      expect(screen.getByTestId('live-map-status')).toHaveTextContent(
        LIVE_MAP_LAYERS_OFF,
      ),
    );
    expect(screen.queryByTestId('live-map-error')).not.toBeInTheDocument();
  });

  it('Stations mode clusters by ICAO region at world zoom and dives on chip click (F37)', async () => {
    const stationAt = (place_key: string, latitude: number, longitude: number) => ({
      ...place,
      place_key,
      latitude,
      longitude,
      reports: [{ observed_at: 'newest', tac: `METAR ${place_key} 031200Z 18012KT` }],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          places: [
            place,
            stationAt('KLAX', 33.9, -118.4),
            stationAt('CYYZ', 43.7, -79.6),
            stationAt('EGLL', 51.5, -0.45),
            hazard,
          ],
        }),
      }),
    );
    vi.mocked(L.divIcon).mockClear();
    map.getZoom.mockReturnValue(2);
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBeGreaterThan(0));
    expect(screen.getByTestId('live-map-mode-stations')).toBeChecked();
    const chipCalls = () =>
      vi
        .mocked(L.divIcon)
        .mock.calls.map((call) => call[0] as { className: string; html: string });
    expect(chipCalls().every((icon) => icon.className === 'live-map-region-chip')).toBe(
      true,
    );
    expect(chipCalls().some((icon) => icon.className === 'live-map-icao-marker')).toBe(
      false,
    );
    expect(
      chipCalls().some(
        (icon) =>
          icon.html.includes('North America (NAM)') && icon.html.includes('>3</span>'),
      ),
    ).toBe(true);
    expect(chipCalls().some((icon) => icon.html.includes('Europe (EUR/NAT)'))).toBe(
      true,
    );
    expect(chipCalls().some((icon) => icon.html.includes('KJFK'))).toBe(false);
    // Area products keep drawing at every zoom.
    expect(L.polygon).toHaveBeenCalled();
    // Hover repaints the chip in the highlighted palette.
    marker.setIcon.mockClear();
    act(() => {
      hovers[0]?.();
    });
    expect(marker.setIcon).toHaveBeenCalled();
    act(() => {
      leaves[0]?.();
    });
    // Click dives into the cluster's member bounds.
    act(() => {
      clicks[0]?.();
    });
    expect(map.flyToBounds).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ padding: [48, 48] }),
    );
    // Zoom within the same level does not repaint. (The file-level setInterval
    // mock fires the 60 s refresh tick at once; a plain zoom has no tick.)
    vi.mocked(window.setInterval).mockImplementation(
      (() => 0) as unknown as typeof setInterval,
    );
    const onZoom = () =>
      (
        map.on.mock.calls.filter((call) => call[0] === 'zoomend').at(-1)?.[1] as
          | (() => void)
          | undefined
      )?.();
    vi.mocked(L.divIcon).mockClear();
    map.getZoom.mockReturnValue(3);
    act(() => {
      onZoom();
    });
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    });
    expect(L.divIcon).not.toHaveBeenCalled();
    // Sub-region level: country chips and the USA coordinate split.
    map.getZoom.mockReturnValue(4);
    clicks.length = 0;
    keys.length = 0;
    act(() => {
      onZoom();
    });
    await waitFor(() => expect(keys.length).toBeGreaterThan(0));
    const names = chipCalls().map((icon) => icon.html);
    expect(names.some((html) => html.includes('USA Northeast'))).toBe(true);
    expect(names.some((html) => html.includes('USA West'))).toBe(true);
    expect(names.some((html) => html.includes('Canada'))).toBe(true);
    expect(names.some((html) => html.includes('United Kingdom'))).toBe(true);
    expect(names.some((html) => html.includes('KJFK'))).toBe(false);
    map.flyToBounds.mockClear();
    act(() => {
      keys[0]?.({ originalEvent: { key: 'Enter', preventDefault: vi.fn() } });
    });
    expect(map.flyToBounds).toHaveBeenCalledTimes(1);
    act(() => {
      keys[0]?.({ originalEvent: { key: 'x' } });
    });
    expect(map.flyToBounds).toHaveBeenCalledTimes(1);
    // Station level: individual ICAO chips exactly as before.
    vi.mocked(L.divIcon).mockClear();
    map.getZoom.mockReturnValue(8);
    act(() => {
      onZoom();
    });
    await waitFor(() =>
      expect(chipCalls().some((icon) => icon.html.includes('KJFK'))).toBe(true),
    );
    expect(chipCalls().every((icon) => icon.className === 'live-map-icao-marker')).toBe(
      true,
    );
  });
  it('keeps the open station card through a data refresh (BUG-2026-12-08 station view pops out)', async () => {
    marker.openPopup.mockClear();
    marker.remove.mockClear();
    map.flyTo.mockClear();
    map.setView.mockClear();
    let refresh: (() => void) | null = null;
    vi.mocked(window.setInterval).mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
    ) => {
      if (timeout === 60_000 && typeof handler === 'function') {
        refresh = handler as () => void;
      }
      return 0 as unknown as ReturnType<typeof setInterval>;
    }) as unknown as typeof setInterval);
    let served = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => {
        served += 1;
        const fresh =
          served === 1
            ? place
            : {
                ...place,
                reports: [
                  {
                    observed_at: 'newer',
                    tac: 'METAR KJFK 031300Z 27015KT',
                    iwxxm: null,
                    issues: [],
                  },
                ],
              };
        return { ok: true, json: async () => ({ places: [fresh] }) };
      }),
    );
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBe(3));
    // World copies draw at -360, 0, 360: the middle one is the on-screen copy.
    act(() => {
      clicks[1]?.();
    });
    await waitFor(() => {
      expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
    });
    expect(marker.openPopup).toHaveBeenCalledTimes(1);
    expect(map.panBy).toHaveBeenCalledTimes(1);
    const drawn = vi.mocked(L.marker).mock.calls.length;

    // The 60 s refresh serves a changed report: layers repaint, the card stays
    // open on the new layer, and the map is not panned a second time.
    await act(async () => {
      refresh?.();
    });
    await waitFor(() => expect(marker.openPopup).toHaveBeenCalledTimes(2));
    expect(vi.mocked(L.marker).mock.calls.length).toBeGreaterThan(drawn);
    expect(map.panBy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
    expect(map.flyTo).not.toHaveBeenCalled();
    // Only the mount-time world view; the refresh never re-sets the view.
    expect(map.setView).toHaveBeenCalledTimes(1);
  });

  it('does not repaint when a refresh serves identical places', async () => {
    marker.openPopup.mockClear();
    marker.remove.mockClear();
    map.flyTo.mockClear();
    map.setView.mockClear();
    let refresh: (() => void) | null = null;
    vi.mocked(window.setInterval).mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
    ) => {
      if (timeout === 60_000 && typeof handler === 'function') {
        refresh = handler as () => void;
      }
      return 0 as unknown as ReturnType<typeof setInterval>;
    }) as unknown as typeof setInterval);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ places: [place] }) }),
    );
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBe(3));
    act(() => {
      clicks[1]?.();
    });
    expect(marker.openPopup).toHaveBeenCalledTimes(1);
    const drawn = vi.mocked(L.marker).mock.calls.length;
    await act(async () => {
      refresh?.();
    });
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2));
    expect(vi.mocked(L.marker).mock.calls.length).toBe(drawn);
    expect(marker.openPopup).toHaveBeenCalledTimes(1);
    expect(marker.remove).not.toHaveBeenCalled();
  });

  it('lists the stations in view and opens a station from its table row (F37 table)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ places: [place] }) }),
    );
    const user = userEvent.setup();
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBe(3));
    const row = screen.getByTestId('live-map-station-row-KJFK');
    expect(row).toHaveTextContent('S 12 kt');
    marker.openPopup.mockClear();
    await user.click(row);
    await waitFor(() => {
      expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
    });
    expect(marker.openPopup).toHaveBeenCalledTimes(1);
    expect(map.flyTo).not.toHaveBeenCalled();
  });

  it('flies in from a region chip when a table row opens a station that is not drawn', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ places: [place] }) }),
    );
    map.getZoom.mockReturnValue(2);
    map.flyTo.mockClear();
    const user = userEvent.setup();
    render(<LiveWorldMap />);
    // At world zoom the table waits for a Find term before it lists rows.
    await waitFor(() =>
      expect(screen.getByTestId('live-map-table-find')).toBeInTheDocument(),
    );
    await user.type(screen.getByTestId('live-map-table-find'), 'KJFK');
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-row-KJFK')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-station-row-KJFK'));
    expect(map.flyTo).toHaveBeenCalledWith([40.6, -73.7], 8);
    // The zoom lands at station level: the chip paints and the card opens.
    map.getZoom.mockReturnValue(8);
    const onZoom = map.on.mock.calls
      .filter((call) => call[0] === 'zoomend')
      .at(-1)?.[1] as (() => void) | undefined;
    act(() => {
      onZoom?.();
    });
    await waitFor(() => {
      expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument();
    });
  });

  it('Health overlay colours the ICAO chips by grade and adds a silent-station card', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ places: [place] }) }),
    );
    const user = userEvent.setup();
    render(<LiveWorldMap />);
    await waitFor(() => expect(clicks.length).toBe(3));
    expect(screen.queryByTestId('live-map-station-grade-KJFK')).not.toBeInTheDocument();
    vi.mocked(L.divIcon).mockClear();
    await user.click(screen.getByTestId('live-map-table-health-overlay'));
    await waitFor(() => {
      expect(screen.getByTestId('live-map-station-grade-KJFK')).toHaveTextContent('F');
    });
    const chipHtml = vi
      .mocked(L.divIcon)
      .mock.calls.map((call) => (call[0] as { html: string }).html);
    expect(chipHtml.some((html) => html.includes('data-grade="F"'))).toBe(true);
    expect(screen.getByTestId('live-map-warnings-count')).toHaveTextContent(
      '1 silent station',
    );
    await user.click(screen.getByTestId('live-map-warnings-show-all'));
    await user.click(screen.getByTestId('live-map-table-health-overlay'));
    await waitFor(() => {
      expect(
        screen.queryByTestId('live-map-station-grade-KJFK'),
      ).not.toBeInTheDocument();
    });
  });
});
