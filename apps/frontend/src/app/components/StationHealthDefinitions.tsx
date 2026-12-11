/**
 * Definitions drawer: Tier 1 metric definitions and "How grades are built".
 * [Corpus: product §F39] [Corpus: domain]
 */

import type { StationHealthMetric } from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_DEFINITIONS_HEADING,
  STATION_HEALTH_METRICS_HEADING,
  STATION_HEALTH_SCORE_HELP,
  STATION_HEALTH_SCORE_HELP_HEADING,
} from '@/utils/stationHealthCopy';

/**
 * Props for the definitions drawer.
 * @example
 * const _ = true;
 */
export interface StationHealthDefinitionsProps {
  metrics: StationHealthMetric[];
}

/**
 * Collapsed drawer with the Tier 1 definitions and grading notes.
 *
 * @param props.metrics - Tier 1 metric registry rows
 * @example
 * const _ = true;
 */
export function StationHealthDefinitions({ metrics }: StationHealthDefinitionsProps) {
  return (
    <details
      className="mt-8 text-sm text-gray-700 dark:text-gray-200"
      data-testid="station-health-definitions"
    >
      <summary className="cursor-pointer font-medium">
        {STATION_HEALTH_DEFINITIONS_HEADING}
      </summary>
      <section className="mt-3" aria-labelledby="station-health-metrics-heading">
        <h2 id="station-health-metrics-heading" className="text-base font-medium">
          {STATION_HEALTH_METRICS_HEADING}
        </h2>
        <ul className="mt-2 space-y-2" data-testid="station-health-metrics">
          {metrics.map((metric) => (
            <li key={metric.id} data-testid={`station-health-metric-${metric.id}`}>
              <span className="font-medium">{metric.label}</span>
              <span className="ml-2 text-gray-600 dark:text-gray-300">
                {metric.description}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section
        className="mt-4 max-w-3xl"
        data-testid="station-health-score-help"
        aria-labelledby="station-health-score-help-heading"
      >
        <h2 id="station-health-score-help-heading" className="text-base font-medium">
          {STATION_HEALTH_SCORE_HELP_HEADING}
        </h2>
        <p className="mt-2 text-gray-600 dark:text-gray-300">
          {STATION_HEALTH_SCORE_HELP}
        </p>
      </section>
    </details>
  );
}
