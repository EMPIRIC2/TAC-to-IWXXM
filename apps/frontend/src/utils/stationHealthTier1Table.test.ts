/**
 * Tier 1 matrix helpers (filter, sort, group, format).
 */
import './stationHealthCopy.test';
import { describe, expect, it } from 'vitest';
import type { StationHealthListItem } from '@/utils/stationHealthApi';
import {
  filterStationHealthTier1Rows,
  formatTier1Cell,
  groupStationHealthTier1Rows,
  hasTier2SecondaryCounts,
  sortStationHealthTier1Rows,
  tier1ByMetricId,
  tier1ColumnLabel,
  tier1SortValue,
} from '@/utils/stationHealthTier1Table';

function station(
  partial: Partial<StationHealthListItem> & Pick<StationHealthListItem, 'icao'>,
): StationHealthListItem {
  return {
    overall_grade: 'B',
    overall_score: 80,
    products: [],
    ...partial,
  };
}

describe('stationHealthTier1Table', () => {
  const sample = [
    station({
      icao: 'KJFK',
      name: 'JFK',
      wmo_region: 'IV',
      overall_grade: 'A',
      tier1_dimensions: [
        {
          id: 'metar_availability',
          label: 'METAR availability',
          score_pct: 95,
          band: 'A',
          numerator: 19,
          denominator: 20,
          source: 'src',
        },
        {
          id: 'taf_availability',
          label: 'TAF availability',
          score_pct: 40,
          band: 'F',
          numerator: 2,
          denominator: 5,
          source: 'src',
        },
      ],
    }),
    station({
      icao: 'EGLL',
      wmo_region: 'VI',
      overall_grade: 'F',
      tier1_dimensions: [
        {
          id: 'metar_availability',
          label: 'METAR availability',
          score_pct: 50,
          band: 'F',
          numerator: 1,
          denominator: 2,
          source: 'src',
        },
      ],
    }),
  ];

  it('maps tier1 dimensions by id and formats cells', () => {
    const first = sample[0];
    expect(first).toBeDefined();
    const byId = tier1ByMetricId(first!.tier1_dimensions);
    const withUnknownId = tier1ByMetricId([
      {
        id: 'not_a_tier1_metric',
        label: 'skip',
        score_pct: 1,
        band: 'A',
        numerator: 1,
        denominator: 1,
        source: '',
      },
      {
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: 1,
        band: 'B',
        numerator: 1,
        denominator: 1,
        source: '',
      },
    ]);
    expect(Object.keys(withUnknownId)).toEqual(['metar_availability']);
    expect(tier1ByMetricId(undefined)).toEqual({});
    expect(byId.metar_availability?.band).toBe('A');
    expect(
      formatTier1Cell({
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: 12,
        band: null as unknown as string,
        numerator: 1,
        denominator: 1,
        source: '',
      }),
    ).toBe('12%/n/a');
    expect(
      formatTier1Cell({
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: 0,
        band: 'A',
        numerator: 0,
        denominator: 1,
        source: '',
      }),
    ).toBe('0%/A');
    expect(formatTier1Cell(byId.metar_availability)).toBe('95%/A');
    expect(formatTier1Cell(undefined)).toBe('-');
    expect(
      formatTier1Cell({
        id: 'metar_timeliness',
        label: 'METAR timeliness',
        score_pct: null,
        band: 'n/a',
        numerator: 0,
        denominator: 0,
        source: '',
      }),
    ).toBe('n/a');
    expect(
      formatTier1Cell({
        id: 'metar_timeliness',
        label: 'METAR timeliness',
        score_pct: Number.NaN,
        band: 'B',
        numerator: 0,
        denominator: 0,
        source: '',
      }),
    ).toBe('B');
    expect(
      formatTier1Cell({
        id: 'metar_timeliness',
        label: 'METAR timeliness',
        score_pct: null,
        band: '  ',
        numerator: 0,
        denominator: 0,
        source: '',
      }),
    ).toBe('n/a');
    expect(tier1SortValue(undefined)).toBeNull();
    expect(
      tier1SortValue({
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: null,
        band: 'pink',
        numerator: 0,
        denominator: 0,
        source: '',
      }),
    ).toBe(-995);
    expect(
      tier1ColumnLabel('metar_availability', {
        metar_availability: 'METAR availability',
      }),
    ).toBe('METAR availability');
    expect(tier1ColumnLabel('metar_availability', {})).toBe('metar_availability');
    expect(
      formatTier1Cell({
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: 80,
        band: '   ',
        numerator: 8,
        denominator: 10,
        source: '',
      }),
    ).toBe('80%/n/a');
    expect(
      tier1SortValue({
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: null,
        band: 'unknown-band',
        numerator: 0,
        denominator: 0,
        source: '',
      }),
    ).toBe(-901);
    expect(
      tier1ByMetricId([
        {
          id: 'not_tier1_metric',
          label: 'Other',
          score_pct: 1,
          band: 'A',
          numerator: 1,
          denominator: 1,
          source: '',
        },
      ]),
    ).toEqual({});
  });

  it('filters by station query and band on any metric', () => {
    expect(
      filterStationHealthTier1Rows(sample, { stationQuery: 'jfk' }).map(
        (row) => row.icao,
      ),
    ).toEqual(['KJFK']);
    expect(
      filterStationHealthTier1Rows(sample, {
        bandFilter: 'F',
        bandMetricId: 'any',
      }).map((row) => row.icao),
    ).toEqual(['KJFK', 'EGLL']);
    expect(
      filterStationHealthTier1Rows(sample, {
        bandFilter: 'A',
        bandMetricId: 'metar_availability',
      }).map((row) => row.icao),
    ).toEqual(['KJFK']);
    expect(
      filterStationHealthTier1Rows(sample, {
        bandFilter: 'A',
        bandMetricId: 'taf_availability',
      }),
    ).toHaveLength(0);
    expect(filterStationHealthTier1Rows(sample, { bandFilter: 'all' })).toHaveLength(2);
    expect(filterStationHealthTier1Rows(sample, { bandFilter: '   ' })).toHaveLength(2);
    expect(
      filterStationHealthTier1Rows([station({ icao: 'KNA', tier1_dimensions: [] })], {
        bandFilter: 'n/a',
        bandMetricId: 'metar_availability',
      }).map((row) => row.icao),
    ).toEqual(['KNA']);
    expect(
      filterStationHealthTier1Rows([station({ icao: 'KZZZ', name: 'Harbor' })], {
        stationQuery: 'harbor',
      }),
    ).toHaveLength(1);
  });

  it('sorts by station, grade, and tier1 metric scores', () => {
    const byStation = sortStationHealthTier1Rows(sample, 'station', 'asc').map(
      (row) => row.icao,
    );
    expect(byStation).toEqual(['EGLL', 'KJFK']);
    const byGradeDesc = sortStationHealthTier1Rows(sample, 'grade', 'desc').map(
      (row) => row.icao,
    );
    expect(byGradeDesc[0]).toBe('EGLL');
    const byMetarAsc = sortStationHealthTier1Rows(
      sample,
      'metar_availability',
      'asc',
    ).map((row) => row.icao);
    expect(byMetarAsc).toEqual(['EGLL', 'KJFK']);
    expect(
      sortStationHealthTier1Rows(sample, 'region', 'asc').map((row) => row.icao),
    ).toEqual(['KJFK', 'EGLL']);
    const sameRegion = [
      station({ icao: 'KBBB', wmo_region: 'IV' }),
      station({ icao: 'KAAA', wmo_region: 'IV' }),
    ];
    expect(
      sortStationHealthTier1Rows(sameRegion, 'region', 'desc').map((row) => row.icao),
    ).toEqual(['KBBB', 'KAAA']);
    const sameGrade = [
      station({ icao: 'KBBB', overall_grade: 'A' }),
      station({ icao: 'KAAA', overall_grade: 'A' }),
    ];
    expect(
      sortStationHealthTier1Rows(sameGrade, 'grade', 'asc').map((row) => row.icao),
    ).toEqual(['KAAA', 'KBBB']);
    expect(
      sortStationHealthTier1Rows(
        [
          station({ icao: 'KNEW', overall_grade: 'Z' }),
          station({ icao: 'KOLD', overall_grade: 'A' }),
        ],
        'grade',
        'asc',
      ).map((row) => row.icao),
    ).toEqual(['KOLD', 'KNEW']);
    expect(
      sortStationHealthTier1Rows(
        [
          station({ icao: 'KZZZ', overall_grade: 'Z' }),
          station({ icao: 'KYYY', overall_grade: 'Z' }),
        ],
        'grade',
        'asc',
      ).map((row) => row.icao),
    ).toEqual(['KYYY', 'KZZZ']);
    const noRegionSort = [
      station({ icao: 'KB', wmo_region: undefined }),
      station({ icao: 'KA', wmo_region: undefined }),
    ];
    expect(
      sortStationHealthTier1Rows(noRegionSort, 'region', 'asc').map((row) => row.icao),
    ).toEqual(['KA', 'KB']);
    const sparseMetric = [
      station({
        icao: 'KAAA',
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'METAR availability',
            score_pct: 10,
            band: 'F',
            numerator: 1,
            denominator: 10,
            source: '',
          },
        ],
      }),
      station({ icao: 'KBBB', tier1_dimensions: [] }),
    ];
    const scoredVsMissing = [sparseMetric[1]!, sparseMetric[0]!];
    expect(
      sortStationHealthTier1Rows(scoredVsMissing, 'metar_availability', 'asc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KAAA', 'KBBB']);
    expect(
      sortStationHealthTier1Rows(sparseMetric, 'metar_availability', 'desc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KBBB', 'KAAA']);
    expect(
      sortStationHealthTier1Rows(sparseMetric, 'metar_availability', 'asc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KAAA', 'KBBB']);
    const bothMissing = [
      station({ icao: 'KBBB', tier1_dimensions: [] }),
      station({ icao: 'KAAA', tier1_dimensions: [] }),
    ];
    expect(
      sortStationHealthTier1Rows(bothMissing, 'metar_availability', 'asc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KAAA', 'KBBB']);
    const scoreBeforeMissing = [
      station({
        icao: 'KSCORE',
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'METAR availability',
            score_pct: 50,
            band: 'C',
            numerator: 5,
            denominator: 10,
            source: '',
          },
        ],
      }),
      station({ icao: 'KMISS', tier1_dimensions: [] }),
      station({
        icao: 'KLOW',
        tier1_dimensions: [
          {
            id: 'metar_availability',
            label: 'METAR availability',
            score_pct: 10,
            band: 'F',
            numerator: 1,
            denominator: 10,
            source: '',
          },
        ],
      }),
    ];
    expect(
      sortStationHealthTier1Rows(scoreBeforeMissing, 'metar_availability', 'asc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KLOW', 'KSCORE', 'KMISS']);
    expect(
      sortStationHealthTier1Rows(scoreBeforeMissing, 'metar_availability', 'desc').map(
        (row) => row.icao,
      ),
    ).toEqual(['KMISS', 'KSCORE', 'KLOW']);
  });

  it('groups by region and grade', () => {
    expect(groupStationHealthTier1Rows(sample, 'none')).toEqual([
      { key: 'all', label: '', stations: sample },
    ]);
    const regionGroups = groupStationHealthTier1Rows(sample, 'region');
    expect(regionGroups.map((group) => group.key)).toEqual(['IV', 'VI']);
    const gradeGroups = groupStationHealthTier1Rows(sample, 'grade');
    expect(gradeGroups.map((group) => group.key).sort()).toEqual(['A', 'F']);
    const unknownRegion = groupStationHealthTier1Rows(
      [station({ icao: 'KUNK', wmo_region: '  ' })],
      'region',
    );
    expect(unknownRegion[0]?.key).toBe('unknown');
    const noRegion = groupStationHealthTier1Rows([station({ icao: 'KNON' })], 'region');
    expect(noRegion[0]?.key).toBe('unknown');
  });

  it('detects tier2 secondary payloads', () => {
    expect(hasTier2SecondaryCounts(sample)).toBe(false);
    expect(
      hasTier2SecondaryCounts([
        station({ icao: 'X', tier2_counts: { nil_cor_amd: { metar: 1 } } }),
      ]),
    ).toBe(true);
    expect(hasTier2SecondaryCounts([station({ icao: 'Y', tier2_counts: {} })])).toBe(
      false,
    );
    expect(
      hasTier2SecondaryCounts([station({ icao: 'Z', tier2_counts: undefined })]),
    ).toBe(false);
  });

  it('groups grade buckets with missing grade as F', () => {
    const groups = groupStationHealthTier1Rows(
      [station({ icao: 'KXXX', overall_grade: '' })],
      'grade',
    );
    expect(groups[0]?.key).toBe('F');
  });
});
