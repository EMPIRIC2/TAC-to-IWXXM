/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * One wrapping control row for the live map: map mode, layer chips, filters,
 * Active reports, temperature unit, and the status text right-aligned.
 * [Corpus: product §F37] [Corpus: ui-style]
 */

import {
  LIVE_MAP_ALL_COUNTRIES,
  LIVE_MAP_ALL_REGIONS,
  LIVE_MAP_FILTER_COUNTRY,
  LIVE_MAP_FILTER_PHENOMENON,
  LIVE_MAP_FILTER_REGION,
  LIVE_MAP_FILTER_TIME,
  LIVE_MAP_FULL_WINDOW,
  LIVE_MAP_LAST_12_HOURS,
  LIVE_MAP_LAST_3_HOURS,
  LIVE_MAP_LAST_6_HOURS,
  LIVE_MAP_LAST_HOUR,
  LIVE_MAP_PHENOMENA,
  LIVE_MAP_VIEWS,
  type MapTimePreset,
} from '@/utils/liveMap';
import { regionFilterNames } from '@/utils/liveMapRegions';
import {
  LIVE_MAP_DISPLAY_MODES,
  LIVE_MAP_MODE_GROUP,
  LIVE_MAP_SHOW_LATEST,
  LIVE_MAP_TEMP_C,
  LIVE_MAP_TEMP_F,
  LIVE_MAP_TEMP_UNIT,
  selectLiveMapMode,
  selectTempUnit,
  type LiveMapDisplayMode,
  type LiveMapTempUnit,
} from '@/utils/liveMapModes';
import { LIVE_MAP_FILTER_ACTIVE } from '@/utils/liveMapValidity';
import { LiveMapLayerChips } from './LiveMapLayerChips';

const filterSelect =
  'h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-900 shadow-sm outline-none focus:ring-2 focus:ring-sky-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
const pill = (on: boolean) =>
  `inline-flex cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
    on
      ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900'
      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300'
  }`;
const filterLabel =
  'inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-gray-400 uppercase';
const AREA_VIEWS = LIVE_MAP_VIEWS.filter(
  (view) => view.id !== 'observations' && view.id !== 'forecasts',
);

/**
 * Compact control bar; props come straight from useLiveWorldMap().
 *
 * @param props - Live map state and setters
 * @example
 * const _ = true;
 */
export function LiveWorldMapControls(props: any) {
  const {
    displayMode,
    setDisplayMode,
    off,
    setOff,
    country,
    setCountry,
    region,
    setRegion,
    timePreset,
    setTimePreset,
    phenomena,
    setPhenomena,
    activeOnly,
    setActiveTouched,
    setActiveOnlyManual,
    tempUnit,
    setTempUnit,
    stationsMode,
    annex3Mode,
    temperaturesMode,
    countries,
    message,
    status,
  } = props;
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-testid="live-map-control-bar"
    >
      <span
        className="inline-flex flex-wrap items-center gap-1.5"
        role="radiogroup"
        aria-label={LIVE_MAP_MODE_GROUP}
        data-testid="live-map-mode-group"
      >
        <span className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
          {LIVE_MAP_MODE_GROUP}
        </span>
        {LIVE_MAP_DISPLAY_MODES.map((mode) => (
          <label key={mode.id} className={pill(displayMode === mode.id)}>
            <input
              type="radio"
              className="sr-only"
              name="live-map-display-mode"
              checked={displayMode === mode.id}
              data-testid={`live-map-mode-${mode.id}`}
              onChange={() => {
                setDisplayMode((current: LiveMapDisplayMode) =>
                  selectLiveMapMode(current, mode.id),
                );
              }}
            />
            {mode.label}
          </label>
        ))}
      </span>
      {stationsMode ? (
        <span
          className="inline-flex flex-wrap items-center gap-2"
          data-testid="live-map-stations-area-layers"
        >
          {AREA_VIEWS.map((view) => (
            <LiveMapLayerChips
              key={view.id}
              label={view.label}
              products={view.products}
              off={off}
              setOff={setOff}
            />
          ))}
        </span>
      ) : null}
      {annex3Mode ? (
        <span
          className="inline-flex flex-wrap items-center gap-2"
          data-testid="live-map-annex3-products"
        >
          {LIVE_MAP_VIEWS.map((view) => (
            <LiveMapLayerChips
              key={view.id}
              label={view.label}
              products={view.products}
              off={off}
              setOff={setOff}
              swatch
            />
          ))}
        </span>
      ) : null}
      <label className={filterLabel}>
        {LIVE_MAP_FILTER_COUNTRY}
        <select
          className={filterSelect}
          value={country}
          data-testid="live-map-country"
          onChange={(event) => {
            setCountry(event.target.value);
          }}
        >
          <option value="all">{LIVE_MAP_ALL_COUNTRIES}</option>
          {countries.map((name: string) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={filterLabel}>
        {LIVE_MAP_FILTER_REGION}
        <select
          className={filterSelect}
          value={region}
          data-testid="live-map-region"
          onChange={(event) => {
            setRegion(event.target.value);
          }}
        >
          <option value="all">{LIVE_MAP_ALL_REGIONS}</option>
          {regionFilterNames().map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={filterLabel}>
        {LIVE_MAP_FILTER_TIME}
        <select
          className={filterSelect}
          value={timePreset}
          data-testid="live-map-time"
          onChange={(event) => {
            setTimePreset(event.target.value as MapTimePreset);
          }}
        >
          <option value="latest">{LIVE_MAP_SHOW_LATEST}</option>
          <option value="1h">{LIVE_MAP_LAST_HOUR}</option>
          <option value="3h">{LIVE_MAP_LAST_3_HOURS}</option>
          <option value="6h">{LIVE_MAP_LAST_6_HOURS}</option>
          <option value="12h">{LIVE_MAP_LAST_12_HOURS}</option>
          <option value="full">{LIVE_MAP_FULL_WINDOW}</option>
        </select>
      </label>
      <label className={pill(activeOnly)}>
        <input
          type="checkbox"
          role="switch"
          className="sr-only"
          checked={activeOnly}
          aria-checked={activeOnly}
          aria-label={LIVE_MAP_FILTER_ACTIVE}
          data-testid="live-map-filter-active-reports"
          onChange={() => {
            setActiveTouched(true);
            setActiveOnlyManual(!activeOnly);
          }}
        />
        {LIVE_MAP_FILTER_ACTIVE}
      </label>
      {annex3Mode ? (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
            {LIVE_MAP_FILTER_PHENOMENON}
          </span>
          {LIVE_MAP_PHENOMENA.map((item) => (
            <label key={item.id} className={pill(phenomena.has(item.id))}>
              <input
                type="checkbox"
                className="sr-only"
                checked={phenomena.has(item.id)}
                data-testid={`phenomenon-${item.id}`}
                onChange={() => {
                  const next = new Set(phenomena);
                  if (next.has(item.id)) {
                    next.delete(item.id);
                  } else {
                    next.add(item.id);
                  }
                  setPhenomena(next);
                }}
              />
              {item.label}
            </label>
          ))}
        </span>
      ) : null}
      {temperaturesMode ? (
        <span
          className="inline-flex flex-wrap items-center gap-1.5"
          role="radiogroup"
          aria-label={LIVE_MAP_TEMP_UNIT}
          data-testid="live-map-temp-unit-group"
        >
          <span className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
            {LIVE_MAP_TEMP_UNIT}
          </span>
          {(
            [
              ['C', LIVE_MAP_TEMP_C],
              ['F', LIVE_MAP_TEMP_F],
            ] as const
          ).map(([unit, label]) => (
            <label
              key={unit}
              className={`inline-flex cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                tempUnit === unit
                  ? 'border-orange-800 bg-orange-800 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300'
              }`}
            >
              <input
                type="radio"
                className="sr-only"
                name="live-map-temp-unit"
                checked={tempUnit === unit}
                data-testid={`live-map-temp-unit-${unit}`}
                onChange={() => {
                  setTempUnit((current: LiveMapTempUnit) =>
                    selectTempUnit(current, unit),
                  );
                }}
              />
              {label}
            </label>
          ))}
        </span>
      ) : null}
      {message ? (
        <p
          className="ml-auto text-sm text-gray-600 dark:text-gray-300"
          data-testid="live-map-error"
        >
          {message}
        </p>
      ) : (
        <p
          className="ml-auto rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200"
          data-testid="live-map-status"
        >
          {status}
        </p>
      )}
    </div>
  );
}
