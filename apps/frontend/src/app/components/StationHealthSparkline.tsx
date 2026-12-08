/**
 * Bar sparkline for one Tier 1 series (bars coloured by band).
 * [Corpus: product §F39]
 */

import type {
  StationHealthSeriesPoint,
  StationHealthSeriesResponse,
} from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_PANEL_SERIES_ERROR,
  STATION_HEALTH_PANEL_SPARKLINE,
} from '@/utils/stationHealthCopy';
import {
  sparklineAriaLabel,
  sparklineBars,
  sparklineCaption,
} from '@/utils/stationHealthStationPanel';

/**
 * Props for the sparkline.
 * @example
 * const _ = true;
 */
export interface StationHealthSparklineProps {
  points: StationHealthSeriesPoint[];
}

/**
 * Accessible bar sparkline with a min/dip caption.
 *
 * @param props.points - Series points in time order
 * @example
 * const _ = true;
 */
export function StationHealthSparkline({ points }: StationHealthSparklineProps) {
  const bars = sparklineBars(points);
  return (
    <figure data-testid="station-health-sparkline">
      <div
        role="img"
        aria-label={sparklineAriaLabel(points)}
        className="flex h-16 items-end gap-px rounded border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-900/40"
      >
        {bars.map((bar) => (
          <span
            key={bar.key}
            title={bar.title}
            className={`flex-1 rounded-sm ${bar.fillClass}`}
            style={{ height: `${bar.heightPct}%` }}
            data-testid="station-health-sparkline-bar"
          />
        ))}
      </div>
      <figcaption
        className="mt-1 text-xs text-gray-600 dark:text-gray-300"
        data-testid="station-health-sparkline-caption"
      >
        {sparklineCaption(points)}
      </figcaption>
    </figure>
  );
}

/**
 * Props for the history block.
 * @example
 * const _ = true;
 */
export interface StationHealthPanelHistoryProps {
  series: StationHealthSeriesResponse | null;
  seriesError: boolean;
}

/**
 * Sparkline heading plus the series, or a short note when the series failed.
 *
 * @param props.series - Loaded series or null while pending
 * @param props.seriesError - True when the series request failed
 * @example
 * const _ = true;
 */
export function StationHealthPanelHistory({
  series,
  seriesError,
}: StationHealthPanelHistoryProps) {
  return (
    <>
      <h3 className="mt-4 text-xs font-medium uppercase text-gray-500">
        {STATION_HEALTH_PANEL_SPARKLINE}
      </h3>
      <div className="mt-2">
        {series ? <StationHealthSparkline points={series.points ?? []} /> : null}
        {seriesError ? (
          <p
            className="text-xs text-gray-600 dark:text-gray-300"
            data-testid="station-health-sparkline-error"
          >
            {STATION_HEALTH_PANEL_SERIES_ERROR}
          </p>
        ) : null}
      </div>
    </>
  );
}
