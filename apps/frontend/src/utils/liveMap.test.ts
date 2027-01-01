/**
 * Live map query, wind text, and IWXXM request.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  boundsOf,
  DEFAULT_LIVE_MAP_BOUNDS,
  fetchLivePlaces,
  isUsableMapBounds,
  pinColor,
  pointerSlack,
  productLabel,
  sanitizeMapBounds,
  shapePaint,
  copyOpacity,
  shiftLatLng,
  shiftPositions,
  WORLD_COPY_LNG_OFFSETS,
  LIVE_MAP_PRODUCTS,
  LIVE_MAP_VIEWS,
} from './liveMap';

const bounds = { west: -80, south: 40, east: -70, north: 41 };

describe('live map helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads map edges and falls back to observations', () => {
    expect(
      boundsOf({
        getBounds: () => ({
          getWest: () => -80,
          getSouth: () => 40,
          getEast: () => -70,
          getNorth: () => 41,
        }),
      }),
    ).toEqual(bounds);
    expect(
      boundsOf({
        getBounds: () => ({
          getWest: () => -284,
          getSouth: () => -80,
          getEast: () => 284,
          getNorth: () => 80,
        }),
      }),
    ).toEqual({ west: -180, south: -80, east: 180, north: 80 });
  });

  it('replaces collapsed Leaflet bounds with a default world box', () => {
    // Staging empty/initial map: west==east==0, south==north≈center lat.
    const collapsed = boundsOf({
      getBounds: () => ({
        getWest: () => 0,
        getSouth: () => 19.973348786110602,
        getEast: () => 0,
        getNorth: () => 19.973348786110602,
      }),
    });
    expect(isUsableMapBounds(collapsed)).toBe(true);
    expect(collapsed).toEqual(DEFAULT_LIVE_MAP_BOUNDS);
    expect(sanitizeMapBounds({ west: 10, south: 20, east: 10, north: 21 })).toEqual(
      DEFAULT_LIVE_MAP_BOUNDS,
    );
    expect(sanitizeMapBounds({ west: -80, south: 41, east: -70, north: 40 })).toEqual(
      DEFAULT_LIVE_MAP_BOUNDS,
    );
    expect(isUsableMapBounds(bounds)).toBe(true);
    expect(sanitizeMapBounds(bounds)).toEqual(bounds);
  });

  it('names layers, times, and the current view', () => {
    expect(pinColor('metar')).toBe('#1d4ed8');
    expect(pinColor('speci')).toBe('#0369a1');
    expect(pinColor('taf')).toBe('#0f766e');
    expect(pinColor('airmet')).toBe('#c2410c');
    expect(pinColor('sigmet')).toBe('#b91c1c');
    expect(pinColor('vaa')).toBe('#6d28d9');
    expect(pinColor('tca')).toBe('#be185d');
    expect(pinColor('vona')).toBe('#4338ca');
    expect(pinColor('metar')).not.toBe(pinColor('speci'));
    expect(pinColor('airmet')).not.toBe(pinColor('sigmet'));
    expect(pinColor('other')).toBe('#1d4ed8');
    expect(shapePaint('sigmet')).toEqual({
      color: '#ffffff',
      weight: 2,
      fillColor: '#b91c1c',
      fillOpacity: 0.45,
    });
    expect(pointerSlack('point')).toBe(6);
    expect(pointerSlack('line')).toBe(12);
    expect(pointerSlack('polygon')).toBe(12);
    expect(pointerSlack('circle')).toBe(12);
    // TC-F37-013 — pin layers exclude space weather (EV-map-results-qa)
    expect([...LIVE_MAP_PRODUCTS].sort()).toEqual(
      ['metar', 'speci', 'taf', 'airmet', 'sigmet', 'vaa', 'tca', 'vona'].sort(),
    );
    expect(LIVE_MAP_PRODUCTS).not.toContain('swxa');
    expect(LIVE_MAP_VIEWS.map((view) => view.id)).toEqual([
      'observations',
      'forecasts',
      'hazards',
      'advisories',
    ]);
    expect(WORLD_COPY_LNG_OFFSETS).toEqual([-360, 0, 360]);
    expect(shiftLatLng(40.6, -73.7, 0)).toEqual([40.6, -73.7]);
    expect(shiftLatLng(40.6, -73.7, 360)).toEqual([40.6, 286.3]);
    expect(shiftLatLng(40.6, -73.7, -360)).toEqual([40.6, -433.7]);
    expect(
      shiftPositions(
        [
          [40, -74],
          [41, -73],
        ],
        360,
      ),
    ).toEqual([
      [40, 286],
      [41, 287],
    ]);
    expect(copyOpacity(0)).toBe(1);
    expect(copyOpacity(1)).toBe(0.45);
    expect(copyOpacity(2)).toBe(0.25);
    expect(productLabel('vaa')).toBe('Volcanic ash');
    expect(productLabel('other')).toBe('OTHER');
  });

  it('keeps places with coordinates and drops the rest', async () => {
    const signal = new AbortController().signal;
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            places: [
              {
                place_key: 'KJFK',
                product: 'metar',
                latitude: 40.6,
                longitude: -73.7,
                reports: [
                  { observed_at: '2026-10-03T12:00:00+00:00', tac: 'METAR KJFK' },
                  { tac: 'missing time' },
                  { observed_at: '2026-10-03T11:00:00+00:00' },
                  null,
                ],
              },
              { place_key: 'BAD' },
              { place_key: 'KJFK', product: 1 },
              { place_key: 'KJFK', product: 'metar', latitude: '40' },
              { place_key: 'KJFK', product: 'metar', latitude: 1, longitude: '2' },
              {
                place_key: 'KJFK',
                product: 'metar',
                latitude: 1,
                longitude: 2,
                reports: 'no',
              },
              null,
              'text',
            ],
          }),
        })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ places: 'nope' }) })
        .mockResolvedValueOnce({ ok: false }),
    );
    const places = await fetchLivePlaces(bounds, 'metar,speci', signal);
    expect(places).toHaveLength(1);
    expect(places[0]?.reports).toHaveLength(1);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).not.toContain('country=');
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).not.toContain('phenomenon');
    await expect(fetchLivePlaces(bounds, 'metar', signal)).resolves.toEqual([]);
    await expect(fetchLivePlaces(bounds, 'metar', signal)).rejects.toThrow(
      'The live map could not be loaded.',
    );
  });

  it('never requests live-map with a zero-area bbox', async () => {
    const signal = new AbortController().signal;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ places: [] }) }),
    );
    await fetchLivePlaces(
      { west: 0, south: 19.973348786110602, east: 0, north: 19.973348786110602 },
      'metar,speci,taf,airmet,sigmet,vaa,tca,vona',
      signal,
    );
    const url = String(vi.mocked(fetch).mock.calls[0]?.[0]);
    expect(url).toContain(`west=${DEFAULT_LIVE_MAP_BOUNDS.west}`);
    expect(url).toContain(`east=${DEFAULT_LIVE_MAP_BOUNDS.east}`);
    expect(url).toContain(`south=${DEFAULT_LIVE_MAP_BOUNDS.south}`);
    expect(url).toContain(`north=${DEFAULT_LIVE_MAP_BOUNDS.north}`);
    expect(url).not.toMatch(/west=0&south=19/);
  });
});
