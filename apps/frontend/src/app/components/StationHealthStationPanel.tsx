/**
 * Full-width station panel under the matrix: grade tiles by window, 30-day METAR
 * availability sparkline, Tier 1 dimensions and products for the selected window.
 * [Corpus: product §F39] [Corpus: api §Station health]
 */

import { useState } from 'react';
import { STATION_HEALTH_PANEL_LOADING } from '@/utils/stationHealthCopy';
import { useStationHealthStationDetail } from '@/utils/stationHealthStationDetail';
import {
  panelWindowKey,
  type StationHealthPanelWindowKey,
} from '@/utils/stationHealthStationPanel';
import { StationHealthPanelHistory } from './StationHealthSparkline';
import {
  StationHealthPanelDimensions,
  StationHealthPanelProducts,
} from './StationHealthStationPanelBody';
import {
  StationHealthPanelWindows,
  StationHealthStationPanelHeader,
} from './StationHealthStationPanelHeader';

/**
 * Props for the station panel.
 * @example
 * const _ = true;
 */
export interface StationHealthStationPanelProps {
  icao: string;
  /** Page window select; the panel starts on this window. */
  windowKey: string;
  metricLabels: Record<string, string>;
  onClose: () => void;
  /** Navigate to the Live map focusing the station; a plain link is used when absent. */
  onOpenLiveMap?: (icao: string) => void;
}

/**
 * Per-station detail panel fed by the detail and series routes.
 *
 * @param props.icao - Station to show
 * @param props.windowKey - Initial window key
 * @param props.metricLabels - Registry labels by metric id
 * @param props.onClose - Close handler
 * @param props.onOpenLiveMap - Optional Live map callback
 * @example
 * const _ = true;
 */
export function StationHealthStationPanel({
  icao,
  windowKey,
  metricLabels,
  onClose,
  onOpenLiveMap,
}: StationHealthStationPanelProps) {
  const { detail, series, seriesError, loading, error } =
    useStationHealthStationDetail(icao);
  const [pickedWindow, setPickedWindow] = useState<StationHealthPanelWindowKey | null>(
    null,
  );
  const activeWindow = pickedWindow ?? panelWindowKey(windowKey);
  const block = detail?.windows?.[activeWindow];

  return (
    <section
      className="mt-6 rounded border border-gray-200 p-4 dark:border-gray-700"
      data-testid="station-health-station-panel"
      aria-labelledby="station-health-station-panel-heading"
    >
      <StationHealthStationPanelHeader
        icao={icao}
        detail={detail}
        gradingProfile={block?.grading_profile}
        onClose={onClose}
        onOpenLiveMap={onOpenLiveMap}
      />

      {loading ? (
        <p
          className="mt-3 text-sm text-gray-600"
          data-testid="station-health-station-panel-loading"
        >
          {STATION_HEALTH_PANEL_LOADING}
        </p>
      ) : null}
      {error ? (
        <p
          className="mt-3 text-sm text-red-700"
          role="alert"
          data-testid="station-health-station-panel-error"
        >
          {error}
        </p>
      ) : null}

      {detail ? (
        <div
          className="mt-4 grid gap-6 md:grid-cols-3"
          data-testid="station-health-panel-body"
        >
          <section aria-label="Grade by window and daily history">
            <StationHealthPanelWindows
              detail={detail}
              activeWindow={activeWindow}
              onPick={setPickedWindow}
            />
            <StationHealthPanelHistory series={series} seriesError={seriesError} />
          </section>
          <StationHealthPanelDimensions block={block} metricLabels={metricLabels} />
          <StationHealthPanelProducts block={block} />
        </div>
      ) : null}
    </section>
  );
}
