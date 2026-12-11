/**
 * Station health filter bar: station search with typeahead plus window / product /
 * grade / region selects in one wrapping row.
 * [Corpus: product §F39] [Corpus: ui-style]
 */

import { useId, useState, type FocusEvent, type KeyboardEvent } from 'react';
import {
  STATION_HEALTH_FILTER_ALL,
  STATION_HEALTH_GRADE_LABEL,
  STATION_HEALTH_PRODUCT_LABEL,
  STATION_HEALTH_REGION_LABEL,
  STATION_HEALTH_REGION_OPTIONS,
  STATION_HEALTH_SEARCH_HELP,
  STATION_HEALTH_SEARCH_LABEL,
  STATION_HEALTH_SEARCH_PLACEHOLDER,
  STATION_HEALTH_WINDOW_LABEL,
} from '@/utils/stationHealthCopy';
import { useStationHealthSuggestions } from '@/utils/stationHealthSearch';

const SELECT_CLASS =
  'rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-900';

/**
 * Filter values owned by the page.
 * @example
 * const _ = true;
 */
export interface StationHealthFilterValues {
  search: string;
  windowKey: string;
  product: string;
  grade: string;
  region: string;
}

/**
 * Props for the filter bar.
 * @example
 * const _ = true;
 */
export interface StationHealthFilterBarProps {
  values: StationHealthFilterValues;
  onChange: (patch: Partial<StationHealthFilterValues>) => void;
  /** Suggestion click: the page sets the search to the ICAO and opens its panel. */
  onPickStation: (icao: string) => void;
}

/**
 * One wrapping row of Station health filters.
 *
 * @param props.values - Current filter values
 * @param props.onChange - Patch handler
 * @param props.onPickStation - Typeahead pick handler
 * @example
 * const _ = true;
 */
export function StationHealthFilterBar({
  values,
  onChange,
  onPickStation,
}: StationHealthFilterBarProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const suggestions = useStationHealthSuggestions(values.search, open);
  const showList = open && suggestions.length > 0;

  const closeOnBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Enter' && showList) {
      event.preventDefault();
      pick((suggestions[0] as { icao: string }).icao);
    }
  };

  const pick = (icao: string) => {
    setOpen(false);
    onPickStation(icao);
  };

  return (
    <section
      className="mt-6 flex flex-wrap items-end gap-3"
      data-testid="station-health-filters"
      aria-label="Station health filters"
    >
      <div
        className="relative flex min-w-[16rem] flex-1 flex-col gap-1 text-sm"
        onBlur={closeOnBlur}
      >
        <label className="flex flex-col gap-1">
          <span>{STATION_HEALTH_SEARCH_LABEL}</span>
          <input
            type="search"
            data-testid="station-health-station-search"
            className={SELECT_CLASS}
            placeholder={STATION_HEALTH_SEARCH_PLACEHOLDER}
            title={STATION_HEALTH_SEARCH_HELP}
            autoComplete="off"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            value={values.search}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            onChange={(event) => {
              setOpen(true);
              onChange({ search: event.target.value });
            }}
          />
        </label>
        {showList ? (
          <ul
            id={listId}
            role="listbox"
            data-testid="station-health-station-suggestions"
            className="absolute left-0 top-full z-20 mt-1 w-full rounded border border-gray-200 bg-white shadow dark:border-gray-700 dark:bg-gray-900"
          >
            {suggestions.map((row) => (
              <li key={row.icao} role="option" aria-selected={false}>
                <button
                  type="button"
                  data-testid={`station-health-station-suggestion-${row.icao}`}
                  className="flex w-full items-center justify-between gap-2 px-2 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800"
                  onClick={() => pick(row.icao)}
                >
                  <span>
                    <span className="font-medium">{row.icao}</span>
                    {row.name ? (
                      <span className="ml-2 text-gray-500">{row.name}</span>
                    ) : null}
                  </span>
                  <span className="text-xs text-gray-500">
                    {row.wmo_region ? `Region ${row.wmo_region}` : ''}
                    {row.overall_grade ? ` · ${row.overall_grade}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span>{STATION_HEALTH_WINDOW_LABEL}</span>
        <select
          data-testid="station-health-window"
          className={SELECT_CLASS}
          value={values.windowKey}
          onChange={(event) => onChange({ windowKey: event.target.value })}
        >
          <option value="6h">Last 6 hours</option>
          <option value="1d">Last 1 day</option>
          <option value="30d">Last 1 month</option>
          <option value="90d">Last 3 months</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>{STATION_HEALTH_PRODUCT_LABEL}</span>
        <select
          data-testid="station-health-product"
          className={SELECT_CLASS}
          value={values.product}
          onChange={(event) => onChange({ product: event.target.value })}
        >
          <option value="all">{STATION_HEALTH_FILTER_ALL}</option>
          <option value="metar">METAR</option>
          <option value="speci">SPECI</option>
          <option value="taf">TAF</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>{STATION_HEALTH_GRADE_LABEL}</span>
        <select
          data-testid="station-health-grade"
          className={SELECT_CLASS}
          value={values.grade}
          onChange={(event) => onChange({ grade: event.target.value })}
        >
          <option value="all">{STATION_HEALTH_FILTER_ALL}</option>
          {['A', 'B', 'C', 'D', 'F'].map((letter) => (
            <option key={letter} value={letter}>
              {letter}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>{STATION_HEALTH_REGION_LABEL}</span>
        <select
          data-testid="station-health-region"
          className={SELECT_CLASS}
          value={values.region}
          onChange={(event) => onChange({ region: event.target.value })}
        >
          <option value="all">{STATION_HEALTH_FILTER_ALL}</option>
          {STATION_HEALTH_REGION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
