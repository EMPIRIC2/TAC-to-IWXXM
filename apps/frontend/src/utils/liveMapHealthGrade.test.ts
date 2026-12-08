/**
 * Live map health overlay helpers (F37 / F39).
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthList: vi.fn(),
}));

import { fetchStationHealthList } from '@/utils/stationHealthApi';
import {
  LIVE_MAP_GRADE_NA,
  chunkIcaos,
  fetchHealthOverlay,
  gradeChipColor,
  gradeLabel,
  gradeRank,
  healthEntriesFromList,
  overlayGradeFor,
  stationIsSilent,
} from './liveMapHealthGrade';

const mockedList = vi.mocked(fetchStationHealthList);

describe('grade helpers', () => {
  it('colours, ranks and labels grades', () => {
    expect(gradeChipColor('A').bg).toBe('#15803d');
    expect(gradeChipColor('f').bg).toBe('#dc2626');
    expect(gradeChipColor(null).bg).toBe('#6b7280');
    expect(gradeChipColor(undefined).bg).toBe('#6b7280');
    expect(gradeRank('F')).toBe(0);
    expect(gradeRank('A')).toBe(3);
    expect(gradeRank(undefined)).toBe(4);
    expect(gradeRank('zzz')).toBe(4);
    expect(gradeLabel('b')).toBe('B');
    expect(gradeLabel(null)).toBe(LIVE_MAP_GRADE_NA);
    expect(gradeLabel('X')).toBe(LIVE_MAP_GRADE_NA);
  });

  it('picks the chip grade from the overlay entries', () => {
    const entries = new Map([
      [
        'TTPP',
        {
          icao: 'TTPP',
          grade: 'B',
          metarAvailabilityNumerator: 5,
          metarAvailabilityDenominator: 6,
        },
      ],
    ]);
    expect(overlayGradeFor(undefined, 'TTPP')).toBeNull();
    expect(overlayGradeFor(entries, 'ttpp')).toBe('B');
    expect(overlayGradeFor(entries, 'MZBZ')).toBe(LIVE_MAP_GRADE_NA);
  });

  it('chunks unique sorted ICAOs', () => {
    expect(chunkIcaos([])).toEqual([]);
    expect(chunkIcaos(['ttpp', 'MZBZ', 'TTPP'], 1)).toEqual([['MZBZ'], ['TTPP']]);
    const many = Array.from(
      { length: 51 },
      (_, index) => `A${String(index).padStart(3, '0')}`,
    );
    expect(chunkIcaos(many).map((chunk) => chunk.length)).toEqual([50, 1]);
  });

  it('maps list rows to entries and finds silent stations', () => {
    const entries = healthEntriesFromList([
      {
        icao: 'ttpp',
        overall_grade: 'A',
        overall_score: 95,
        products: [],
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'x',
            band: 'ok',
            numerator: 6,
            denominator: 6,
            source: 's',
          },
        ],
      },
      { icao: 'MZBZ', overall_grade: 'F', overall_score: 10, products: [] },
      {
        icao: 'MKJP',
        overall_grade: 'F',
        overall_score: 0,
        products: [],
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'x',
            band: 'fail',
            numerator: 0,
            denominator: 6,
            source: 's',
          },
        ],
      },
    ]);
    expect(entries.get('TTPP')).toEqual({
      icao: 'TTPP',
      grade: 'A',
      metarAvailabilityNumerator: 6,
      metarAvailabilityDenominator: 6,
    });
    expect(entries.get('MZBZ')?.metarAvailabilityNumerator).toBeNull();
    expect(stationIsSilent(entries.get('MKJP'))).toBe(true);
    expect(stationIsSilent(entries.get('MZBZ'))).toBe(false);
    expect(stationIsSilent(entries.get('TTPP'))).toBe(false);
    expect(stationIsSilent(undefined)).toBe(false);
  });
});

describe('fetchHealthOverlay', () => {
  it('requests one chunk per 50 ICAOs and merges the rows', async () => {
    mockedList.mockImplementation(async (params) => ({
      window: '6h',
      computed_at: 'now',
      stations: (params?.icao ?? '')
        .split(',')
        .slice(0, 1)
        .map((icao) => ({ icao, overall_grade: 'B', overall_score: 80, products: [] })),
      summary: { station_count: 1, grade_counts: {} },
    }));
    const many = Array.from(
      { length: 51 },
      (_, index) => `B${String(index).padStart(3, '0')}`,
    );
    const controller = new AbortController();
    const entries = await fetchHealthOverlay(many, controller.signal);
    expect(mockedList).toHaveBeenCalledTimes(2);
    expect(mockedList.mock.calls[0]?.[0]).toMatchObject({
      window: '6h',
      limit: 5000,
      signal: controller.signal,
    });
    expect(mockedList.mock.calls[0]?.[0]?.icao?.split(',')).toHaveLength(50);
    expect(entries.get('B000')?.grade).toBe('B');
    expect(entries.get('B050')?.grade).toBe('B');
    expect(entries.size).toBe(2);
  });
});
