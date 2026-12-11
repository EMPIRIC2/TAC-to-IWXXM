/**
 * Header row of the "Stations in view" table: title, count, Find, Sort,
 * Product / Weather / Age filters and the Health overlay checkbox.
 * [Corpus: product §F37] [Corpus: ui-style]
 */

import {
  LIVE_MAP_TABLE_AGES,
  LIVE_MAP_TABLE_FIND,
  LIVE_MAP_TABLE_HEALTH_OVERLAY,
  LIVE_MAP_TABLE_PRODUCTS,
  LIVE_MAP_TABLE_TITLE,
  LIVE_MAP_TABLE_WEATHER,
  availableSorts,
  stationCountText,
  type StationTableAge,
  type StationTableFilters,
  type StationTableProduct,
  type StationTableSort,
  type StationTableWeather,
} from '@/utils/liveMapStationTable';

const control =
  'h-8 rounded-md border border-gray-200 bg-white px-2 text-xs font-medium text-gray-900 shadow-sm outline-none focus:ring-2 focus:ring-sky-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white';

/**
 * Props for the table header.
 * @example
 * const _ = true;
 */
export type LiveMapStationTableHeaderProps = {
  shown: number;
  total: number;
  filters: StationTableFilters;
  onFilters: (next: StationTableFilters) => void;
  sort: StationTableSort;
  onSort: (next: StationTableSort) => void;
  overlayOn: boolean;
  onOverlay: (next: boolean) => void;
  overlayLoading: boolean;
  overlayError: boolean;
};

/**
 * One wrapping header row with the title, count and controls.
 *
 * @param props - Header state and callbacks
 * @example
 * const _ = true;
 */
export function LiveMapStationTableHeader({
  shown,
  total,
  filters,
  onFilters,
  sort,
  onSort,
  overlayOn,
  onOverlay,
  overlayLoading,
  overlayError,
}: LiveMapStationTableHeaderProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-testid="live-map-station-table-header"
    >
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
        {LIVE_MAP_TABLE_TITLE}
      </h2>
      <span
        className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200"
        data-testid="live-map-table-count"
      >
        {stationCountText(shown, total)}
      </span>
      <input
        type="search"
        className={`${control} min-w-[10rem]`}
        placeholder={LIVE_MAP_TABLE_FIND}
        aria-label={LIVE_MAP_TABLE_FIND}
        value={filters.find}
        data-testid="live-map-table-find"
        onChange={(event) => {
          onFilters({ ...filters, find: event.target.value });
        }}
      />
      <select
        className={control}
        aria-label="Sort"
        value={sort}
        data-testid="live-map-table-sort"
        onChange={(event) => {
          onSort(event.target.value as StationTableSort);
        }}
      >
        {availableSorts(overlayOn).map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        className={control}
        aria-label="Product"
        value={filters.product}
        data-testid="live-map-table-product"
        onChange={(event) => {
          onFilters({ ...filters, product: event.target.value as StationTableProduct });
        }}
      >
        {LIVE_MAP_TABLE_PRODUCTS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        className={control}
        aria-label="Weather"
        value={filters.weather}
        data-testid="live-map-table-weather"
        onChange={(event) => {
          onFilters({ ...filters, weather: event.target.value as StationTableWeather });
        }}
      >
        {LIVE_MAP_TABLE_WEATHER.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        className={control}
        aria-label="Age"
        value={filters.age}
        data-testid="live-map-table-age"
        onChange={(event) => {
          onFilters({ ...filters, age: event.target.value as StationTableAge });
        }}
      >
        {LIVE_MAP_TABLE_AGES.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200">
        <input
          type="checkbox"
          className="h-4 w-4 accent-gray-900"
          checked={overlayOn}
          data-testid="live-map-table-health-overlay"
          onChange={() => {
            onOverlay(!overlayOn);
          }}
        />
        {LIVE_MAP_TABLE_HEALTH_OVERLAY}
        {overlayLoading ? (
          <span className="text-gray-400" data-testid="live-map-table-health-loading">
            loading
          </span>
        ) : null}
        {overlayError ? (
          <span className="text-red-600" data-testid="live-map-table-health-error">
            unavailable
          </span>
        ) : null}
      </label>
    </div>
  );
}
