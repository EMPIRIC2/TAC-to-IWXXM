/**
 * TC-SH-017 / TC-SH-020 - station search and series clients.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./apiBase', () => ({
  apiUrl: (path: string) => `https://api.example.test/api/v1${path}`,
}));

import {
  fetchStationHealthSeries,
  fetchStationHealthStationSearch,
  STATION_HEALTH_SERIES_METRICS,
} from './stationHealthApi';

describe('stationHealthStationApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the nine Tier 1 metric ids', () => {
    expect(STATION_HEALTH_SERIES_METRICS).toHaveLength(9);
  });

  it('skips the request for an empty query', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchStationHealthStationSearch('   ')).resolves.toEqual({
      stations: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('searches with q and optional limit, trims to 32 chars', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ stations: [{ icao: 'TTPP', name: 'Piarco' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const body = await fetchStationHealthStationSearch(' ttp ', { limit: 5 });
    expect(body.stations[0]?.icao).toBe('TTPP');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      '/station-health/stations?q=ttp&limit=5',
    );
    await fetchStationHealthStationSearch('x'.repeat(40));
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(`q=${'x'.repeat(32)}`);
    expect(String(fetchMock.mock.calls[1]?.[0])).not.toContain('limit=');
  });

  it('throws on a non-OK search response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }));
    await expect(fetchStationHealthStationSearch('bad')).rejects.toThrow(/400/);
  });

  it('fetches a series with metric, window and bucket', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ icao: 'TTPP', metric: 'metar_availability', points: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const body = await fetchStationHealthSeries('ttpp', {
      metric: 'metar_availability',
      window: '30d',
      bucket: '1d',
    });
    expect(body.icao).toBe('TTPP');
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain('/station-health/TTPP/series?metric=metar_availability');
    expect(url).toContain('window=30d');
    expect(url).toContain('bucket=1d');
    await fetchStationHealthSeries('TTPP', { metric: 'taf_timeliness' });
    const bare = String(fetchMock.mock.calls[1]?.[0]);
    expect(bare).not.toContain('window=');
    expect(bare).not.toContain('bucket=');
  });

  it('rejects an invalid ICAO and a non-OK series response', async () => {
    await expect(
      fetchStationHealthSeries('nope!', { metric: 'metar_availability' }),
    ).rejects.toThrow(/valid ICAO/);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(
      fetchStationHealthSeries('TTPP', { metric: 'metar_availability' }),
    ).rejects.toThrow(/404/);
  });
});
