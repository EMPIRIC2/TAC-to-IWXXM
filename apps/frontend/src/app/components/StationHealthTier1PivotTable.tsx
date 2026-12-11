/**
 * Tier 1 station × metric matrix with filter, group, sort, and pivot layout.
 * [Corpus: product §F39] [Corpus: ui-style-guide]
 */

import { useMemo, useState } from 'react';
import type {
  StationHealthListItem,
  StationHealthMetric,
} from '@/utils/stationHealthApi';
import {
  formatStationHealthRegion,
  STATION_HEALTH_COL_GRADE,
  STATION_HEALTH_COL_REGION,
  STATION_HEALTH_COL_STATION,
  STATION_HEALTH_FILTER_ALL,
  STATION_HEALTH_TIER1_BAND_FILTER_LABEL,
  STATION_HEALTH_TIER1_BAND_METRIC_LABEL,
  STATION_HEALTH_TIER1_GROUP_LABEL,
  STATION_HEALTH_TIER1_LAYOUT_LABEL,
  STATION_HEALTH_TIER1_SEARCH_LABEL,
  STATION_HEALTH_TIER1_TABLE_CAPTION,
  STATION_HEALTH_TIER2_SECONDARY_HEADING,
} from '@/utils/stationHealthCopy';
import {
  filterStationHealthTier1Rows,
  formatTier1Cell,
  groupStationHealthTier1Rows,
  hasTier2SecondaryCounts,
  sortStationHealthTier1Rows,
  STATION_HEALTH_TIER1_METRIC_IDS,
  tier1ByMetricId,
  tier1ColumnLabel,
  type StationHealthTier1GroupBy,
  type StationHealthTier1Layout,
  type StationHealthTier1MetricId,
  type StationHealthTier1SortDir,
  type StationHealthTier1SortKey,
} from '@/utils/stationHealthTier1Table';

const BAND_OPTIONS = [
  'all',
  'A',
  'B',
  'C',
  'F',
  'black',
  'pink',
  'grey',
  'n/a',
] as const;

const MAX_TRANSPOSE_STATIONS = 24;

/**
 * Type `StationHealthTier1PivotTableProps`.
 * @example
 * const _ = true;
 */
export type StationHealthTier1PivotTableProps = {
  stations: StationHealthListItem[];
  metrics: StationHealthMetric[];
  /** Row click handler; the row for `selectedIcao` is highlighted. */
  onSelectStation?: (icao: string) => void;
  selectedIcao?: string | null;
};

/**
 * Interactive Tier 1 matrix (station rows × metric columns by default).
 *
 * @example
 * const _ = true;
 */
export function StationHealthTier1PivotTable({
  stations,
  metrics,
  onSelectStation,
  selectedIcao = null,
}: StationHealthTier1PivotTableProps) {
  const [stationQuery, setStationQuery] = useState('');
  const [bandFilter, setBandFilter] = useState<string>('all');
  const [bandMetricId, setBandMetricId] = useState<StationHealthTier1MetricId | 'any'>(
    'any',
  );
  const [groupBy, setGroupBy] = useState<StationHealthTier1GroupBy>('none');
  const [layout, setLayout] = useState<StationHealthTier1Layout>('station-rows');
  const [sortKey, setSortKey] = useState<StationHealthTier1SortKey>('station');
  const [sortDir, setSortDir] = useState<StationHealthTier1SortDir>('asc');
  const [hiddenColumns, setHiddenColumns] = useState<
    Partial<Record<StationHealthTier1MetricId, true>>
  >({});

  const metricLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of metrics) {
      map[row.id] = row.label;
    }
    return map;
  }, [metrics]);

  const visibleMetricIds = useMemo(
    () => STATION_HEALTH_TIER1_METRIC_IDS.filter((id) => hiddenColumns[id] !== true),
    [hiddenColumns],
  );

  const processed = useMemo(() => {
    const filtered = filterStationHealthTier1Rows(stations, {
      stationQuery,
      bandFilter,
      bandMetricId,
    });
    const sorted = sortStationHealthTier1Rows(filtered, sortKey, sortDir);
    const grouped = groupStationHealthTier1Rows(sorted, groupBy);
    return { filtered, sorted, grouped };
  }, [stations, stationQuery, bandFilter, bandMetricId, sortKey, sortDir, groupBy]);

  const showTier2 = hasTier2SecondaryCounts(stations);

  const toggleSort = (key: StationHealthTier1SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir('asc');
  };

  const sortIndicator = (key: StationHealthTier1SortKey): string => {
    if (sortKey !== key) {
      return '';
    }
    return sortDir === 'asc' ? ' ▲' : ' ▼';
  };

  const transposeStations = processed.sorted.slice(0, MAX_TRANSPOSE_STATIONS);
  const transposeTruncated = processed.sorted.length > MAX_TRANSPOSE_STATIONS;

  const renderStationRow = (row: StationHealthListItem) => {
    const byId = tier1ByMetricId(row.tier1_dimensions);
    const selected = selectedIcao === row.icao;
    const rowTone = selected
      ? 'bg-blue-50 dark:bg-blue-950/40'
      : onSelectStation
        ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900/40'
        : '';
    return (
      <tr
        key={row.icao}
        className={`border-b border-gray-100 dark:border-gray-800 ${rowTone}`}
        data-testid={`station-health-row-${row.icao}`}
        data-selected={selected ? 'true' : undefined}
        aria-selected={onSelectStation ? selected : undefined}
        onClick={onSelectStation ? () => onSelectStation(row.icao) : undefined}
      >
        <td className="py-2 pr-4">
          <span className="font-medium">{row.icao}</span>
          {row.name ? <span className="ml-2 text-gray-500">{row.name}</span> : null}
        </td>
        <td className="py-2 pr-4" data-testid={`station-health-region-${row.icao}`}>
          {formatStationHealthRegion(row.wmo_region)}
        </td>
        <td className="py-2 pr-4" data-testid={`station-health-grade-${row.icao}`}>
          {row.overall_grade}
        </td>
        {visibleMetricIds.map((metricId) => (
          <td
            key={metricId}
            className="py-2 pr-4 whitespace-nowrap"
            data-testid={`station-health-tier1-cell-${row.icao}-${metricId}`}
            title={byId[metricId]?.source ?? ''}
          >
            {formatTier1Cell(byId[metricId])}
          </td>
        ))}
      </tr>
    );
  };

  const renderStationLayout = () => (
    <>
      {processed.grouped.map((group) => (
        <tbody key={group.key}>
          {group.label ? (
            <tr
              className="bg-gray-50 dark:bg-gray-900/40"
              data-testid={`station-health-group-${group.key}`}
            >
              <td
                colSpan={3 + visibleMetricIds.length}
                className="py-2 pr-4 text-sm font-medium text-gray-800 dark:text-gray-100"
              >
                {group.label} ({group.stations.length})
              </td>
            </tr>
          ) : null}
          {group.stations.map((row) => renderStationRow(row))}
        </tbody>
      ))}
    </>
  );

  const renderMetricLayout = () => (
    <tbody>
      {visibleMetricIds.map((metricId) => (
        <tr
          key={metricId}
          className="border-b border-gray-100 dark:border-gray-800"
          data-testid={`station-health-metric-row-${metricId}`}
        >
          <td className="py-2 pr-4 font-medium">
            {tier1ColumnLabel(metricId, metricLabels)}
          </td>
          {transposeStations.map((station) => {
            const dim = tier1ByMetricId(station.tier1_dimensions)[metricId];
            return (
              <td
                key={`${metricId}-${station.icao}`}
                className="py-2 pr-4 whitespace-nowrap text-xs"
                data-testid={`station-health-pivot-cell-${metricId}-${station.icao}`}
              >
                <span className="block font-medium">{station.icao}</span>
                {formatTier1Cell(dim)}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );

  return (
    <div className="mt-6 space-y-4" data-testid="station-health-tier1-pivot">
      <section
        className="flex flex-wrap gap-3"
        data-testid="station-health-tier1-controls"
        aria-label="Tier 1 matrix controls"
      >
        <label className="flex flex-col gap-1 text-sm">
          <span>{STATION_HEALTH_TIER1_SEARCH_LABEL}</span>
          <input
            type="search"
            data-testid="station-health-tier1-search"
            className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
            value={stationQuery}
            onChange={(event) => setStationQuery(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>{STATION_HEALTH_TIER1_BAND_FILTER_LABEL}</span>
          <select
            data-testid="station-health-tier1-band-filter"
            className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
            value={bandFilter}
            onChange={(event) => setBandFilter(event.target.value)}
          >
            {BAND_OPTIONS.map((band) => (
              <option key={band} value={band}>
                {band === 'all' ? STATION_HEALTH_FILTER_ALL : band}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>{STATION_HEALTH_TIER1_BAND_METRIC_LABEL}</span>
          <select
            data-testid="station-health-tier1-band-metric"
            className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
            value={bandMetricId}
            onChange={(event) =>
              setBandMetricId(event.target.value as StationHealthTier1MetricId | 'any')
            }
          >
            <option value="any">{STATION_HEALTH_FILTER_ALL}</option>
            {STATION_HEALTH_TIER1_METRIC_IDS.map((id) => (
              <option key={id} value={id}>
                {tier1ColumnLabel(id, metricLabels)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>{STATION_HEALTH_TIER1_GROUP_LABEL}</span>
          <select
            data-testid="station-health-tier1-group"
            className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
            value={groupBy}
            onChange={(event) =>
              setGroupBy(event.target.value as StationHealthTier1GroupBy)
            }
          >
            <option value="none">No grouping</option>
            <option value="region">WMO region</option>
            <option value="grade">Overall grade</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>{STATION_HEALTH_TIER1_LAYOUT_LABEL}</span>
          <select
            data-testid="station-health-tier1-layout"
            className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
            value={layout}
            onChange={(event) =>
              setLayout(event.target.value as StationHealthTier1Layout)
            }
          >
            <option value="station-rows">Stations as rows</option>
            <option value="metric-rows">Metrics as rows (pivot)</option>
          </select>
        </label>
      </section>

      <fieldset
        className="flex flex-wrap gap-3 text-sm"
        data-testid="station-health-tier1-column-visibility"
      >
        <legend className="sr-only">Column visibility</legend>
        {STATION_HEALTH_TIER1_METRIC_IDS.map((id) => (
          <label key={id} className="inline-flex items-center gap-1">
            <input
              type="checkbox"
              checked={hiddenColumns[id] !== true}
              data-testid={`station-health-tier1-col-${id}`}
              onChange={(event) =>
                setHiddenColumns((prev) => {
                  const next = { ...prev };
                  if (event.target.checked) {
                    delete next[id];
                  } else {
                    next[id] = true;
                  }
                  return next;
                })
              }
            />
            {tier1ColumnLabel(id, metricLabels)}
          </label>
        ))}
      </fieldset>

      <div className="max-h-[420px] overflow-auto" data-testid="station-health-table">
        <table className="min-w-full border-collapse text-left text-sm">
          <caption className="sr-only">{STATION_HEALTH_TIER1_TABLE_CAPTION}</caption>
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              {layout === 'station-rows' ? (
                <>
                  <th className="py-2 pr-4 font-medium">
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-2 hover:underline"
                      data-testid="station-health-sort-station"
                      onClick={() => toggleSort('station')}
                    >
                      {STATION_HEALTH_COL_STATION}
                      {sortIndicator('station')}
                    </button>
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-2 hover:underline"
                      data-testid="station-health-sort-region"
                      onClick={() => toggleSort('region')}
                    >
                      {STATION_HEALTH_COL_REGION}
                      {sortIndicator('region')}
                    </button>
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-2 hover:underline"
                      data-testid="station-health-sort-grade"
                      onClick={() => toggleSort('grade')}
                    >
                      {STATION_HEALTH_COL_GRADE}
                      {sortIndicator('grade')}
                    </button>
                  </th>
                  {visibleMetricIds.map((metricId) => (
                    <th
                      key={metricId}
                      className="py-2 pr-4 font-medium"
                      data-testid={`station-health-col-tier1-${metricId}`}
                    >
                      <button
                        type="button"
                        className="text-left font-medium underline-offset-2 hover:underline"
                        onClick={() => toggleSort(metricId)}
                      >
                        {tier1ColumnLabel(metricId, metricLabels)}
                        {sortIndicator(metricId)}
                      </button>
                    </th>
                  ))}
                </>
              ) : (
                <>
                  <th className="py-2 pr-4 font-medium">Metric</th>
                  {transposeStations.map((station) => (
                    <th key={station.icao} className="py-2 pr-4 font-medium text-xs">
                      {station.icao}
                    </th>
                  ))}
                </>
              )}
            </tr>
          </thead>
          {layout === 'station-rows' ? renderStationLayout() : renderMetricLayout()}
        </table>
        {layout === 'metric-rows' && transposeTruncated ? (
          <p
            className="mt-2 text-xs text-gray-600 dark:text-gray-300"
            data-testid="station-health-pivot-truncate-note"
          >
            Pivot view shows the first {MAX_TRANSPOSE_STATIONS} stations after filters (
            {processed.sorted.length} total).
          </p>
        ) : null}
      </div>

      <p
        className="text-xs text-gray-600 dark:text-gray-300"
        data-testid="station-health-tier1-row-count"
      >
        {processed.filtered.length} station
        {processed.filtered.length === 1 ? '' : 's'} in matrix
      </p>

      {showTier2 ? (
        <details
          className="text-sm text-gray-700 dark:text-gray-200"
          data-testid="station-health-tier2-secondary"
        >
          <summary className="cursor-pointer font-medium">
            {STATION_HEALTH_TIER2_SECONDARY_HEADING}
          </summary>
          <ul className="mt-2 space-y-1">
            {stations
              .filter(
                (row) =>
                  row.tier2_counts &&
                  typeof row.tier2_counts === 'object' &&
                  Object.keys(row.tier2_counts).length > 0,
              )
              .map((row) => (
                <li key={row.icao} data-testid={`station-health-tier2-${row.icao}`}>
                  <span className="font-medium">{row.icao}</span>
                  <span className="ml-2 text-xs">
                    {JSON.stringify(row.tier2_counts)}
                  </span>
                </li>
              ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
