/**
 * Station table data hook (F37 / F39).
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LivePlace } from '@/models/liveMap';

vi.mock('@/utils/liveMapHealthGrade', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/liveMapHealthGrade')>();
  return { ...actual, fetchHealthOverlay: vi.fn() };
});

import { fetchHealthOverlay } from '@/utils/liveMapHealthGrade';
import { useLiveMapStationTableData } from './useLiveMapStationTableData';

const metar: LivePlace = {
  place_key: 'TTPP',
  product: 'metar',
  latitude: 10.6,
  longitude: -61.3,
  geometry: { kind: 'point' },
  reports: [
    {
      observed_at: new Date().toISOString(),
      tac: 'METAR TTPP 081200Z 09012KT 9999 FEW018 28/24 Q1012',
    },
  ],
};
const sigmet: LivePlace = {
  place_key: 'TTZP-3',
  product: 'sigmet',
  latitude: 12,
  longitude: -62,
  geometry: { kind: 'polygon', coordinates: [[12, -62]] },
  reports: [
    {
      observed_at: new Date().toISOString(),
      tac: 'TTZP SIGMET 3 VALID 081200/081600 TTPP- TTZP PIARCO FIR EMBD TS',
      valid_from: new Date(Date.now() - 60_000).toISOString(),
      valid_to: new Date(Date.now() + 3_600_000).toISOString(),
    },
  ],
};

describe('useLiveMapStationTableData', () => {
  it('builds rows and cards, and grades them when the overlay turns on', async () => {
    vi.mocked(fetchHealthOverlay).mockResolvedValue(
      new Map([
        [
          'TTPP',
          {
            icao: 'TTPP',
            grade: 'F',
            metarAvailabilityNumerator: 0,
            metarAvailabilityDenominator: 6,
          },
        ],
      ]),
    );
    const { result } = renderHook(() =>
      useLiveMapStationTableData([metar, sigmet], 0, true),
    );
    expect(result.current.stationRows.map((row) => row.icao)).toEqual(['TTPP']);
    expect(result.current.stationRows[0]?.grade).toBeNull();
    expect(result.current.warningCards.map((card) => card.product)).toEqual(['sigmet']);
    expect(result.current.healthEntries).toBeUndefined();
    act(() => {
      result.current.setHealthOverlay(true);
    });
    expect(result.current.healthLoading).toBe(true);
    await waitFor(() => expect(result.current.stationRows[0]?.grade).toBe('F'));
    expect(result.current.healthLoading).toBe(false);
    expect(result.current.healthError).toBe(false);
    expect(result.current.warningCards.map((card) => card.product)).toEqual([
      'sigmet',
      'silent',
    ]);
  });

  it('keeps only the places inside the map bounds', () => {
    const { result } = renderHook(() =>
      useLiveMapStationTableData([metar, sigmet], 0, true, {
        west: -70,
        south: 11,
        east: -50,
        north: 20,
      }),
    );
    expect(result.current.stationRows).toEqual([]);
    expect(result.current.warningCards.map((card) => card.product)).toEqual(['sigmet']);
  });

  it('keeps rows empty and the overlay off outside Stations mode', () => {
    vi.mocked(fetchHealthOverlay).mockClear();
    const { result } = renderHook(() =>
      useLiveMapStationTableData([metar, sigmet], 0, false),
    );
    act(() => {
      result.current.setHealthOverlay(true);
    });
    expect(result.current.stationRows).toEqual([]);
    expect(result.current.healthEntries).toBeUndefined();
    expect(result.current.healthLoading).toBe(false);
    expect(result.current.warningCards).toHaveLength(1);
    expect(fetchHealthOverlay).not.toHaveBeenCalled();
  });
});
