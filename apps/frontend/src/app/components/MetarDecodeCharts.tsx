/**
 * METAR field summary cards with simple charts (F9 decode deepen).
 */

import type { MetarFieldMetric } from '@/utils/metarDecodeMetrics';

/**
 * Type `MetarDecodeChartsProps`.
 * @example
 * const _ = true;
 */
type MetarDecodeChartsProps = {
  metrics: MetarFieldMetric[];
};

/**
 * Horizontal bar for non-wind METAR dimensions.
 *
 * @param props.percent - Fill 0–100
 * @param props.label - Accessible label for the bar
 */
function FieldBar({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="mt-2" aria-hidden>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="h-full rounded-full bg-sky-600 dark:bg-sky-400"
          style={{ width: `${clamped}%` }}
          data-testid="metar-chart-bar"
        />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/**
 * Simple compass glyph for steady wind direction.
 *
 * @param props.degrees - Wind direction in degrees true
 */
function WindCompass({ degrees }: { degrees: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className="mt-1 h-10 w-10"
      role="img"
      aria-label={`Wind from ${degrees} degrees`}
      data-testid="metar-wind-compass"
    >
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="currentColor"
        className="text-slate-400"
      />
      <line
        x1="24"
        y1="24"
        x2="24"
        y2="8"
        stroke="currentColor"
        className="text-sky-700 dark:text-sky-300"
        strokeWidth="3"
        transform={`rotate(${degrees} 24 24)`}
      />
    </svg>
  );
}

/**
 * Summary cards for wind, visibility, sky, temperature, and pressure.
 *
 * @param props.metrics - Parsed METAR metrics
 * @example
 * const _ = true;
 */
export function MetarDecodeCharts({ metrics }: MetarDecodeChartsProps) {
  if (metrics.length === 0) {
    return null;
  }
  return (
    <section
      className="mb-4 grid gap-2 sm:grid-cols-2"
      data-testid="metar-decode-charts"
      aria-label="METAR field summary"
    >
      {metrics.map((m) => (
        <article
          key={m.kind}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900/40"
          data-testid={`metar-chart-${m.kind}`}
        >
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {m.title}
          </h4>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {m.primary}
          </p>
          {m.secondary ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">{m.secondary}</p>
          ) : null}
          {m.kind === 'wind' && typeof m.windDegrees === 'number' ? (
            <WindCompass degrees={m.windDegrees} />
          ) : null}
          {m.kind === 'wind' && m.windDegrees === null ? (
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Variable direction
            </p>
          ) : null}
          {typeof m.barPercent === 'number' && m.kind !== 'wind' ? (
            <FieldBar percent={m.barPercent} label={`${m.title} chart`} />
          ) : null}
          <p className="mt-1 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {m.code}
          </p>
        </article>
      ))}
    </section>
  );
}
