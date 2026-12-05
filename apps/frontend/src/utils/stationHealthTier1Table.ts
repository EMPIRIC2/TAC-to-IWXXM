/**
 * Tier 1 station-health matrix helpers (filter, sort, group, pivot layout).
 * [Corpus: product §F39] [Corpus: ui-style-guide]
 */

import type {
  StationHealthListItem,
  StationTier1Dimension,
} from '@/utils/stationHealthApi';
import { STATION_HEALTH_NA } from '@/utils/stationHealthCopy';

/** Definite Tier 1 WMO/ICAO metric ids (one table column each). */
export const STATION_HEALTH_TIER1_METRIC_IDS = [
  'metar_availability',
  'metar_timeliness',
  'taf_availability',
  'taf_timeliness',
  'tac_syntax_validity',
  'iwxxm_xsd_pass',
  'iwxxm_schematron_pass',
  'metar_rule_conformance',
  'taf_rule_conformance',
] as const;

/**
 * Type `StationHealthTier1MetricId`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1MetricId =
  (typeof STATION_HEALTH_TIER1_METRIC_IDS)[number];

/**
 * Type `StationHealthTier1GroupBy`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1GroupBy = 'none' | 'region' | 'grade';

/**
 * Type `StationHealthTier1Layout`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1Layout = 'station-rows' | 'metric-rows';

/**
 * Type `StationHealthTier1SortKey`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1SortKey =
  | 'station'
  | 'region'
  | 'grade'
  | StationHealthTier1MetricId;

/**
 * Type `StationHealthTier1SortDir`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1SortDir = 'asc' | 'desc';

const BAND_ORDER: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  F: 4,
  pink: 5,
  black: 6,
  grey: 7,
  'n/a': 8,
};

/**
 * Map Tier 1 dimensions by metric id.
 *
 * @param dims - API dimension rows
 * @returns Lookup keyed by metric id
 * @example
 * const _ = true;
 */
export function tier1ByMetricId(
  dims: StationTier1Dimension[] | null | undefined,
): Partial<Record<StationHealthTier1MetricId, StationTier1Dimension>> {
  const out: Partial<Record<StationHealthTier1MetricId, StationTier1Dimension>> = {};
  for (const row of dims ?? []) {
    if (
      STATION_HEALTH_TIER1_METRIC_IDS.includes(row.id as StationHealthTier1MetricId)
    ) {
      out[row.id as StationHealthTier1MetricId] = row;
    }
  }
  return out;
}

/**
 * Format one Tier 1 cell for the matrix (score and band).
 *
 * @param dim - Dimension row or undefined
 * @returns Compact operator text
 * @example
 * const _ = true;
 */
export function formatTier1Cell(dim: StationTier1Dimension | undefined): string {
  if (!dim) {
    return STATION_HEALTH_NA;
  }
  const score =
    dim.score_pct == null || Number.isNaN(Number(dim.score_pct))
      ? null
      : `${Number(dim.score_pct).toFixed(0)}%`;
  const band = (dim.band ?? 'n/a').trim() || 'n/a';
  if (score) {
    return `${score}/${band}`;
  }
  return band;
}

/**
 * Numeric sort key for a Tier 1 dimension (nulls last in ascending order).
 *
 * @param dim - Dimension row
 * @returns Sortable number or null
 * @example
 * const _ = true;
 */
export function tier1SortValue(dim: StationTier1Dimension | undefined): number | null {
  if (!dim) {
    return null;
  }
  if (dim.score_pct != null && !Number.isNaN(Number(dim.score_pct))) {
    return Number(dim.score_pct);
  }
  const bandRank = BAND_ORDER[dim.band] ?? 99;
  return -1000 + bandRank;
}

/**
 * Compare two nullable numeric sort keys (missing values sort last).
 *
 * @param left - Left sort value
 * @param right - Right sort value
 * @param dir - Sort direction
 * @returns Comparator result
 */
function compareNullableNumber(
  left: number | null,
  right: number | null,
  dir: StationHealthTier1SortDir,
): number {
  const mult = dir === 'asc' ? 1 : -1;
  if (left == null && right == null) {
    return 0;
  }
  if (left == null) {
    return 1 * mult;
  }
  if (right == null) {
    return -1 * mult;
  }
  return (left - right) * mult;
}

/**
 * Filter stations for the interactive matrix.
 *
 * @param stations - Raw API rows
 * @param options - Client filters (station search, band, metric scope)
 * @returns Filtered rows
 * @example
 * const _ = true;
 */
export function filterStationHealthTier1Rows(
  stations: StationHealthListItem[],
  options: {
    stationQuery?: string;
    bandFilter?: string;
    bandMetricId?: StationHealthTier1MetricId | 'any';
  },
): StationHealthListItem[] {
  const query = (options.stationQuery ?? '').trim().toLowerCase();
  const band = (options.bandFilter ?? '').trim();
  const bandMetric = options.bandMetricId ?? 'any';
  return stations.filter((row) => {
    if (query) {
      const hay = `${row.icao} ${row.name ?? ''}`.toLowerCase();
      if (!hay.includes(query)) {
        return false;
      }
    }
    if (!band || band === 'all') {
      return true;
    }
    const byId = tier1ByMetricId(row.tier1_dimensions);
    const ids = bandMetric === 'any' ? STATION_HEALTH_TIER1_METRIC_IDS : [bandMetric];
    return ids.some((id) => (byId[id]?.band ?? 'n/a') === band);
  });
}

/**
 * ICAO tie-breaker multiplied by sort direction.
 *
 * @param a - Left row
 * @param b - Right row
 * @param mult - Asc/desc multiplier
 * @returns Comparator result
 */
function compareStationIcao(
  a: StationHealthListItem,
  b: StationHealthListItem,
  mult: number,
): number {
  return a.icao.localeCompare(b.icao) * mult;
}

/**
 * Primary comparison with ICAO tie-break.
 *
 * @param primary - Signed primary diff (before mult)
 * @param a - Left row
 * @param b - Right row
 * @param mult - Asc/desc multiplier
 * @returns Comparator result
 */
function compareWithIcaoTie(
  primary: number,
  a: StationHealthListItem,
  b: StationHealthListItem,
  mult: number,
): number {
  return primary !== 0 ? primary * mult : compareStationIcao(a, b, mult);
}

/**
 * Compare two station rows for a Tier 1 matrix column.
 *
 * @param a - Left row
 * @param b - Right row
 * @param sortKey - Column key
 * @param sortDir - Sort direction
 * @returns Comparator result
 */
function compareStationHealthTier1RowPair(
  a: StationHealthListItem,
  b: StationHealthListItem,
  sortKey: StationHealthTier1SortKey,
  sortDir: StationHealthTier1SortDir,
): number {
  const mult = sortDir === 'asc' ? 1 : -1;
  if (sortKey === 'station') {
    return compareStationIcao(a, b, mult);
  }
  if (sortKey === 'region') {
    const primary = (a.wmo_region ?? 'unknown').localeCompare(
      b.wmo_region ?? 'unknown',
    );
    return compareWithIcaoTie(primary, a, b, mult);
  }
  if (sortKey === 'grade') {
    const primary =
      (BAND_ORDER[a.overall_grade] ?? 99) - (BAND_ORDER[b.overall_grade] ?? 99);
    return compareWithIcaoTie(primary, a, b, mult);
  }
  const aDim = tier1ByMetricId(a.tier1_dimensions)[sortKey];
  const bDim = tier1ByMetricId(b.tier1_dimensions)[sortKey];
  const cmp = compareNullableNumber(
    tier1SortValue(aDim),
    tier1SortValue(bDim),
    sortDir,
  );
  return cmp !== 0 ? cmp : compareStationIcao(a, b, mult);
}

/**
 * Sort stations for the matrix.
 *
 * @param stations - Rows to sort
 * @param sortKey - Column key
 * @param sortDir - Direction
 * @returns New sorted array
 * @example
 * const _ = true;
 */
export function sortStationHealthTier1Rows(
  stations: StationHealthListItem[],
  sortKey: StationHealthTier1SortKey,
  sortDir: StationHealthTier1SortDir,
): StationHealthListItem[] {
  const copy = [...stations];
  copy.sort((a, b) => compareStationHealthTier1RowPair(a, b, sortKey, sortDir));
  return copy;
}

/**
 * Type `StationHealthTier1Group`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1Group = {
  key: string;
  label: string;
  stations: StationHealthListItem[];
};

/**
 * Group sorted stations for section headers.
 *
 * @param stations - Rows
 * @param groupBy - Grouping mode
 * @returns Group list (single group when none)
 * @example
 * const _ = true;
 */
export function groupStationHealthTier1Rows(
  stations: StationHealthListItem[],
  groupBy: StationHealthTier1GroupBy,
): StationHealthTier1Group[] {
  if (groupBy === 'none') {
    return [{ key: 'all', label: '', stations }];
  }
  const buckets = new Map<string, StationHealthListItem[]>();
  for (const row of stations) {
    const key =
      groupBy === 'region'
        ? (row.wmo_region ?? 'unknown').trim() || 'unknown'
        : row.overall_grade || 'F';
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, groupStations]) => ({
      key,
      label: groupBy === 'region' ? `WMO region ${key}` : `Grade ${key}`,
      stations: groupStations,
    }));
}

/**
 * Resolve column label from metrics registry with fallback.
 *
 * @param metricId - Tier 1 id
 * @param labels - Registry id → label
 * @returns Header text
 * @example
 * const _ = true;
 */
export function tier1ColumnLabel(
  metricId: StationHealthTier1MetricId,
  labels: Record<string, string>,
): string {
  return labels[metricId] ?? metricId;
}

/**
 * Return true when any station exposes non-empty Tier 2 count maps.
 *
 * @param stations - API rows
 * @returns Whether tier-2 counts exist on any row
 * @example
 * const _ = true;
 */
export function hasTier2SecondaryCounts(stations: StationHealthListItem[]): boolean {
  return stations.some((row) => {
    const counts = row.tier2_counts;
    if (!counts || typeof counts !== 'object') {
      return false;
    }
    return Object.keys(counts).length > 0;
  });
}
