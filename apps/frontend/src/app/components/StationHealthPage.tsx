/**
 * Public Station health dashboard - filters, stat tiles, Tier 1 matrix, station panel (F39).
 * [Corpus: product §F39] [Corpus: api §Station health] [Corpus: ui-style]
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchStationHealthList,
  fetchStationHealthMetrics,
  type StationHealthListItem,
  type StationHealthMetric,
} from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_EMPTY,
  STATION_HEALTH_INTRO,
  STATION_HEALTH_LOAD_ERROR,
  STATION_HEALTH_LOADING,
  STATION_HEALTH_PAGE_TITLE,
} from '@/utils/stationHealthCopy';
import {
  classifyStationSearch,
  STATION_HEALTH_SEARCH_DEBOUNCE_MS,
} from '@/utils/stationHealthSearch';
import { computeStationHealthStats } from '@/utils/stationHealthStats';
import { STATION_HEALTH_TIER1_METRIC_IDS } from '@/utils/stationHealthTier1Table';
import { readStationFromUrl, writeStationToUrl } from '@/utils/stationHealthUrl';
import { shellFrameClass, useLiveConvertLayout } from '@/utils/liveConvertLayout';
import { StationHealthDefinitions } from './StationHealthDefinitions';
import {
  StationHealthFilterBar,
  type StationHealthFilterValues,
} from './StationHealthFilterBar';
import { StationHealthStationPanel } from './StationHealthStationPanel';
import { StationHealthStatsRow } from './StationHealthStats';
import { StationHealthTier1PivotTable } from './StationHealthTier1PivotTable';

/** Default page size when no region or station filter is selected. */
const DEFAULT_LIST_LIMIT = 100;
/** Cap when a region, ICAO list, or text search narrows the registry. */
const FILTERED_LIST_LIMIT = 5000;

/**
 * Drop the sentinel "all" filter value from API query params.
 *
 * @param value - Select value
 * @returns Undefined when the filter is All
 */
function optionalFilter(value: string): string | undefined {
  return value === 'all' ? undefined : value;
}

/**
 * Loading / error / empty line under the stat tiles.
 *
 * @param props.loading - Fetch in flight
 * @param props.error - Operator error copy
 * @param props.count - Loaded station count
 * @returns Status paragraph or null
 * @example
 * const _ = true;
 */
function StationHealthListStatus({
  loading,
  error,
  count,
}: {
  loading: boolean;
  error: string | null;
  count: number;
}) {
  if (loading) {
    return (
      <p className="mt-6 text-sm text-gray-600" data-testid="station-health-loading">
        {STATION_HEALTH_LOADING}
      </p>
    );
  }
  if (error) {
    return (
      <p
        className="mt-6 text-sm text-red-700"
        data-testid="station-health-error"
        role="alert"
      >
        {error}
      </p>
    );
  }
  if (count === 0) {
    return (
      <p className="mt-6 text-sm text-gray-600" data-testid="station-health-empty">
        {STATION_HEALTH_EMPTY}
      </p>
    );
  }
  return null;
}

/**
 * Props for the Station health page.
 * @example
 * const _ = true;
 */
export interface StationHealthPageProps {
  /** Navigate to the Live map tab focusing a station (shell callback). */
  onOpenLiveMap?: (icao: string) => void;
}

/**
 * Station health dashboard with API filters, stat tiles, Tier 1 matrix and station panel.
 *
 * The open station is mirrored in `?station=ICAO` so a deep link opens its panel.
 *
 * @param props.onOpenLiveMap - Optional Live map callback for the station panel
 * @example
 * const _ = true;
 */
export function StationHealthPage({ onOpenLiveMap }: StationHealthPageProps = {}) {
  const { layout } = useLiveConvertLayout();
  const frame = shellFrameClass(layout.span);
  const [stations, setStations] = useState<StationHealthListItem[]>([]);
  const [metrics, setMetrics] = useState<StationHealthMetric[]>([]);
  const [gradeCounts, setGradeCounts] = useState<Record<string, number>>({});
  const [stationTotal, setStationTotal] = useState<number | undefined>(undefined);
  const [filters, setFilters] = useState<StationHealthFilterValues>(() => ({
    search: readStationFromUrl(),
    windowKey: '6h',
    product: 'all',
    grade: 'all',
    region: 'all',
  }));
  const [debouncedSearch, setDebouncedSearch] = useState(filters.search);
  const [selectedIcao, setSelectedIcao] = useState<string | null>(
    () => readStationFromUrl() || null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(filters.search),
      STATION_HEALTH_SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  useEffect(() => {
    writeStationToUrl(selectedIcao);
  }, [selectedIcao]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const regionFilter = optionalFilter(filters.region);
    const search = classifyStationSearch(debouncedSearch);
    const narrowed = Boolean(regionFilter || search.icao || search.q);
    try {
      const [list, registry] = await Promise.all([
        fetchStationHealthList({
          window: filters.windowKey,
          product: optionalFilter(filters.product),
          grade: optionalFilter(filters.grade),
          region: regionFilter,
          icao: search.icao,
          q: search.q,
          limit: narrowed ? FILTERED_LIST_LIMIT : DEFAULT_LIST_LIMIT,
        }),
        fetchStationHealthMetrics(),
      ]);
      setStations(list.stations ?? []);
      setGradeCounts(list.summary?.grade_counts ?? {});
      setStationTotal(list.summary?.station_count);
      setMetrics(registry.metrics ?? []);
    } catch {
      setError(STATION_HEALTH_LOAD_ERROR);
      setStations([]);
    } finally {
      setLoading(false);
    }
  }, [
    filters.windowKey,
    filters.product,
    filters.grade,
    filters.region,
    debouncedSearch,
  ]);

  /* eslint-disable react-hooks/set-state-in-effect -- refetch when filters change */
  useEffect(() => {
    void load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const tier1Metrics = useMemo(
    () =>
      metrics.filter((row) =>
        STATION_HEALTH_TIER1_METRIC_IDS.includes(
          row.id as (typeof STATION_HEALTH_TIER1_METRIC_IDS)[number],
        ),
      ),
    [metrics],
  );
  const metricLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of tier1Metrics) {
      map[row.id] = row.label;
    }
    return map;
  }, [tier1Metrics]);
  const stats = useMemo(
    () => computeStationHealthStats(stations, gradeCounts, stationTotal),
    [stations, gradeCounts, stationTotal],
  );

  const patchFilters = useCallback((patch: Partial<StationHealthFilterValues>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const pickStation = useCallback((icao: string) => {
    const code = icao.trim().toUpperCase();
    setFilters((prev) => ({ ...prev, search: code }));
    setDebouncedSearch(code);
    setSelectedIcao(code);
  }, []);

  const selectStation = useCallback((icao: string) => {
    setSelectedIcao(icao);
  }, []);

  const closePanel = useCallback(() => {
    setSelectedIcao(null);
  }, []);

  return (
    <main
      className={`mx-auto w-full px-4 py-6 ${frame}`}
      data-testid="station-health-page"
    >
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
        {STATION_HEALTH_PAGE_TITLE}
      </h1>
      <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-300">
        {STATION_HEALTH_INTRO}
      </p>

      <StationHealthFilterBar
        values={filters}
        onChange={patchFilters}
        onPickStation={pickStation}
      />

      <StationHealthStatsRow stats={stats} />

      <StationHealthListStatus
        loading={loading}
        error={error}
        count={stations.length}
      />

      {!loading && !error && stations.length > 0 ? (
        <StationHealthTier1PivotTable
          stations={stations}
          metrics={tier1Metrics}
          onSelectStation={selectStation}
          selectedIcao={selectedIcao}
        />
      ) : null}

      {selectedIcao ? (
        <StationHealthStationPanel
          key={selectedIcao}
          icao={selectedIcao}
          windowKey={filters.windowKey}
          metricLabels={metricLabels}
          onClose={closePanel}
          onOpenLiveMap={onOpenLiveMap}
        />
      ) : null}

      <StationHealthDefinitions metrics={tier1Metrics} />
    </main>
  );
}
