/**
 * Station panel header (identity line + actions) and the grade-by-window tiles.
 * [Corpus: product §F39]
 */

import type { StationHealthDetailResponse } from '@/utils/stationHealthApi';
import {
  formatStationHealthRegion,
  STATION_HEALTH_PANEL_CLOSE,
  STATION_HEALTH_PANEL_GRADE_BY_WINDOW,
  STATION_HEALTH_PANEL_LIVE_MAP,
  STATION_HEALTH_PANEL_PROFILE,
  STATION_HEALTH_PANEL_RECORDS,
} from '@/utils/stationHealthCopy';
import {
  bandFillClass,
  STATION_HEALTH_PANEL_WINDOWS,
  type StationHealthPanelWindowKey,
} from '@/utils/stationHealthStationPanel';
import { liveMapHrefForStation } from '@/utils/stationHealthUrl';

/**
 * Props for the panel header.
 * @example
 * const _ = true;
 */
export interface StationHealthStationPanelHeaderProps {
  icao: string;
  detail: StationHealthDetailResponse | null;
  gradingProfile: string | undefined;
  onClose: () => void;
  onOpenLiveMap?: (icao: string) => void;
}

/**
 * Identity line (ICAO, name, region, profile, record count) with Live map and Close.
 *
 * @param props.icao - Station id
 * @param props.detail - Loaded detail or null
 * @param props.gradingProfile - Profile of the active window
 * @param props.onClose - Close handler
 * @param props.onOpenLiveMap - Optional Live map callback (plain link when absent)
 * @example
 * const _ = true;
 */
export function StationHealthStationPanelHeader({
  icao,
  detail,
  gradingProfile,
  onClose,
  onOpenLiveMap,
}: StationHealthStationPanelHeaderProps) {
  return (
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <h2
        id="station-health-station-panel-heading"
        className="flex flex-wrap items-baseline gap-2 text-lg font-medium"
      >
        <span data-testid="station-health-panel-icao">{icao}</span>
        {detail?.name ? <span className="text-gray-500">{detail.name}</span> : null}
        {detail ? (
          <span
            className="text-sm font-normal text-gray-600 dark:text-gray-300"
            data-testid="station-health-panel-meta"
          >
            {formatStationHealthRegion(detail.wmo_region)} ·{' '}
            {STATION_HEALTH_PANEL_PROFILE} {gradingProfile ?? '-'} ·{' '}
            {detail.record_count} {STATION_HEALTH_PANEL_RECORDS}
          </span>
        ) : null}
      </h2>
      <nav className="flex gap-3 text-sm" aria-label="Station panel actions">
        {onOpenLiveMap ? (
          <button
            type="button"
            className="underline underline-offset-2"
            data-testid="station-health-panel-live-map"
            onClick={() => onOpenLiveMap(icao)}
          >
            {STATION_HEALTH_PANEL_LIVE_MAP}
          </button>
        ) : (
          <a
            className="underline underline-offset-2"
            data-testid="station-health-panel-live-map"
            href={liveMapHrefForStation(icao)}
          >
            {STATION_HEALTH_PANEL_LIVE_MAP}
          </a>
        )}
        <button
          type="button"
          className="underline underline-offset-2"
          data-testid="station-health-panel-close"
          onClick={onClose}
        >
          {STATION_HEALTH_PANEL_CLOSE}
        </button>
      </nav>
    </header>
  );
}

/**
 * Props for the window tiles.
 * @example
 * const _ = true;
 */
export interface StationHealthPanelWindowsProps {
  detail: StationHealthDetailResponse;
  activeWindow: StationHealthPanelWindowKey;
  onPick: (key: StationHealthPanelWindowKey) => void;
}

/**
 * Grade tiles for 6h / 1d / 30d / 90d; the active one drives the other columns.
 *
 * @param props.detail - Loaded detail
 * @param props.activeWindow - Selected window key
 * @param props.onPick - Tile click handler
 * @example
 * const _ = true;
 */
export function StationHealthPanelWindows({
  detail,
  activeWindow,
  onPick,
}: StationHealthPanelWindowsProps) {
  return (
    <>
      <h3 className="text-xs font-medium uppercase text-gray-500">
        {STATION_HEALTH_PANEL_GRADE_BY_WINDOW}
      </h3>
      <div
        className="mt-2 grid grid-cols-4 gap-2"
        data-testid="station-health-panel-windows"
      >
        {STATION_HEALTH_PANEL_WINDOWS.map((row) => {
          const win = detail.windows?.[row.key];
          const active = row.key === activeWindow;
          return (
            <button
              key={row.key}
              type="button"
              data-testid={`station-health-panel-window-${row.key}`}
              aria-pressed={active}
              onClick={() => onPick(row.key)}
              className={`flex flex-col items-center rounded border p-2 text-sm ${
                active
                  ? 'border-blue-500 ring-1 ring-blue-500'
                  : 'border-gray-200 dark:border-gray-700'
              }`}
            >
              <span className="text-xs text-gray-500">{row.label}</span>
              <span
                className={`mt-1 rounded px-2 py-0.5 font-semibold text-white ${bandFillClass(win?.overall_grade)}`}
              >
                {win?.overall_grade ?? '-'}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
