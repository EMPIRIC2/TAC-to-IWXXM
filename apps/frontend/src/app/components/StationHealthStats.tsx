/**
 * Station health stat tiles row with the Live evaluation one-liner and Details toggle.
 * [Corpus: product §F39] [Corpus: ui-style]
 */

import { useState } from 'react';
import type { StationHealthEvalBenchmark } from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_EVAL_DETAILS,
  STATION_HEALTH_EVAL_HIDE_DETAILS,
  STATION_HEALTH_STATS_BELOW_LINE,
  STATION_HEALTH_STATS_EVAL,
  STATION_HEALTH_STATS_BELOW_LINE_HELP,
  STATION_HEALTH_STATS_GRADED,
  STATION_HEALTH_STATS_MIX,
  STATION_HEALTH_STATS_SILENT,
  STATION_HEALTH_STATS_SILENT_HELP,
} from '@/utils/stationHealthCopy';
import { bandFillClass } from '@/utils/stationHealthStationPanel';
import {
  formatEvalOneLiner,
  formatSilentStations,
  type StationHealthStats,
} from '@/utils/stationHealthStats';
import { StationHealthEvalPanel } from './StationHealthEvalPanel';

const TILE_CLASS =
  'flex min-w-[10rem] flex-1 flex-col gap-1 rounded border border-gray-200 p-3 text-sm dark:border-gray-700';

/**
 * Props for the stats row.
 * @example
 * const _ = true;
 */
export interface StationHealthStatsProps {
  stats: StationHealthStats;
}

/**
 * Stat tiles: graded count, grade mix bar, ICAO line, silent stations, live evaluation.
 *
 * @param props.stats - Computed tile values
 * @example
 * const _ = true;
 */
export function StationHealthStatsRow({ stats }: StationHealthStatsProps) {
  const [snapshot, setSnapshot] = useState<StationHealthEvalBenchmark | null>(null);
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="mt-6" aria-label="Station health summary">
      <div className="flex flex-wrap gap-3" data-testid="station-health-stats">
        <div className={TILE_CLASS} data-testid="station-health-stat-graded">
          <span className="text-xs uppercase text-gray-500">
            {STATION_HEALTH_STATS_GRADED}
          </span>
          <span className="text-2xl font-semibold">
            {stats.graded}
            <span className="ml-1 text-sm font-normal text-gray-500">
              of {stats.total}
            </span>
          </span>
        </div>
        <div
          className={`${TILE_CLASS} min-w-[14rem]`}
          data-testid="station-health-stat-mix"
        >
          <span className="text-xs uppercase text-gray-500">
            {STATION_HEALTH_STATS_MIX}
          </span>
          <div
            className="flex h-2 w-full overflow-hidden rounded bg-gray-200 dark:bg-gray-700"
            aria-hidden="true"
          >
            {stats.gradeMix.map((row) =>
              row.count > 0 ? (
                <span
                  key={row.grade}
                  className={bandFillClass(row.grade)}
                  style={{ width: `${row.pct}%` }}
                  data-testid={`station-health-grade-bar-${row.grade}`}
                />
              ) : null,
            )}
          </div>
          <div
            className="flex flex-wrap gap-2 text-xs text-gray-700 dark:text-gray-200"
            data-testid="station-health-summary"
          >
            {stats.gradeMix.map((row) => (
              <span
                key={row.grade}
                data-testid={`station-health-grade-count-${row.grade}`}
              >
                {row.grade}: {row.count}
              </span>
            ))}
          </div>
        </div>
        <div
          className={TILE_CLASS}
          data-testid="station-health-stat-below-line"
          title={STATION_HEALTH_STATS_BELOW_LINE_HELP}
        >
          <span className="text-xs uppercase text-gray-500">
            {STATION_HEALTH_STATS_BELOW_LINE}
          </span>
          <span className="text-2xl font-semibold">{stats.belowIcaoLine}</span>
        </div>
        <div
          className={TILE_CLASS}
          data-testid="station-health-stat-silent"
          title={STATION_HEALTH_STATS_SILENT_HELP}
        >
          <span className="text-xs uppercase text-gray-500">
            {STATION_HEALTH_STATS_SILENT}
          </span>
          <span className="text-2xl font-semibold">{stats.silent.length}</span>
          <span
            className="text-xs text-gray-600 dark:text-gray-300"
            data-testid="station-health-stat-silent-list"
          >
            {formatSilentStations(stats.silent)}
          </span>
        </div>
        <div
          className={`${TILE_CLASS} min-w-[18rem]`}
          data-testid="station-health-stat-eval"
        >
          <span className="text-xs uppercase text-gray-500">
            {STATION_HEALTH_STATS_EVAL}
          </span>
          <span data-testid="station-health-eval-one-liner">
            {formatEvalOneLiner(snapshot)}
          </span>
          <button
            type="button"
            className="self-start text-xs underline underline-offset-2"
            data-testid="station-health-eval-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? STATION_HEALTH_EVAL_HIDE_DETAILS : STATION_HEALTH_EVAL_DETAILS}
          </button>
        </div>
      </div>
      <div hidden={!expanded} data-testid="station-health-eval-details">
        <StationHealthEvalPanel onLoaded={setSnapshot} />
      </div>
    </section>
  );
}
