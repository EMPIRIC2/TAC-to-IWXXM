/**
 * TC-SH-017 - station panel data hook.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const fetchStationHealthDetail = vi.fn();
const fetchStationHealthSeries = vi.fn();
vi.mock('./stationHealthApi', () => ({
  fetchStationHealthDetail: (...args: unknown[]) => fetchStationHealthDetail(...args),
  fetchStationHealthSeries: (...args: unknown[]) => fetchStationHealthSeries(...args),
}));

import { useStationHealthStationDetail } from './stationHealthStationDetail';

const detail = { icao: 'TTPP', wmo_region: 'IV', record_count: 3, windows: {} };
const series = { icao: 'TTPP', metric: 'metar_availability', points: [] };

describe('useStationHealthStationDetail', () => {
  beforeEach(() => {
    fetchStationHealthDetail.mockReset();
    fetchStationHealthSeries.mockReset();
  });

  it('loads detail and series', async () => {
    fetchStationHealthDetail.mockResolvedValue(detail);
    fetchStationHealthSeries.mockResolvedValue(series);
    const { result } = renderHook(() => useStationHealthStationDetail('TTPP'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.series).toEqual(series);
    });
    expect(result.current.detail).toEqual(detail);
    expect(fetchStationHealthSeries).toHaveBeenCalledWith(
      'TTPP',
      expect.objectContaining({
        metric: 'metar_availability',
        window: '30d',
        bucket: '1d',
      }),
    );
  });

  it('reports detail and series failures separately', async () => {
    fetchStationHealthDetail.mockRejectedValue(new Error('x'));
    fetchStationHealthSeries.mockRejectedValue(new Error('y'));
    const { result } = renderHook(() => useStationHealthStationDetail('TTPP'));
    await waitFor(() => {
      expect(result.current.error).toMatch(/could not be loaded/);
      expect(result.current.seriesError).toBe(true);
    });
    expect(result.current.loading).toBe(false);
  });

  it('ignores responses after the station changed', async () => {
    let resolveDetail: (value: unknown) => void = () => {};
    let rejectSeries: (reason: unknown) => void = () => {};
    fetchStationHealthDetail
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDetail = resolve;
          }),
      )
      .mockResolvedValue(detail);
    fetchStationHealthSeries
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectSeries = reject;
          }),
      )
      .mockResolvedValue(series);
    const { result, rerender } = renderHook(
      ({ icao }: { icao: string }) => useStationHealthStationDetail(icao),
      { initialProps: { icao: 'TTPP' } },
    );
    rerender({ icao: 'MZBZ' });
    await waitFor(() => {
      expect(result.current.detail).toEqual(detail);
    });
    resolveDetail({ ...detail, icao: 'STALE' });
    rejectSeries(new Error('late'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result.current.detail?.icao).toBe('TTPP');
    expect(result.current.seriesError).toBe(false);
  });
  it('ignores a late detail failure and a late series result after the station changed', async () => {
    let rejectDetail: (reason: unknown) => void = () => {};
    let resolveSeries: (value: unknown) => void = () => {};
    fetchStationHealthDetail
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectDetail = reject;
          }),
      )
      .mockResolvedValue(detail);
    fetchStationHealthSeries
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSeries = resolve;
          }),
      )
      .mockResolvedValue(series);
    const { result, rerender } = renderHook(
      ({ icao }: { icao: string }) => useStationHealthStationDetail(icao),
      { initialProps: { icao: 'TTPP' } },
    );
    rerender({ icao: 'MZBZ' });
    await waitFor(() => {
      expect(result.current.series).toEqual(series);
    });
    rejectDetail(new Error('late'));
    resolveSeries({ ...series, icao: 'STALE' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result.current.error).toBeNull();
    expect(result.current.series?.icao).toBe('TTPP');
  });
});
