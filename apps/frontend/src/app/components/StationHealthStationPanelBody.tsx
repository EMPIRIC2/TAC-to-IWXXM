/**
 * Station panel columns (b) Tier 1 dimensions and (c) products / Tier 2 / top issues.
 * [Corpus: product §F39] [Corpus: domain]
 */

import type { StationHealthDetailWindow } from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_NONE,
  STATION_HEALTH_PANEL_DIMENSIONS,
  STATION_HEALTH_PANEL_NO_WINDOW,
  STATION_HEALTH_PANEL_PRODUCTS,
  STATION_HEALTH_PANEL_TIER2,
  STATION_HEALTH_PANEL_TOP_ISSUES,
} from '@/utils/stationHealthCopy';
import {
  bandFillClass,
  dimensionBarPct,
  dimensionScoreText,
  orderedTier1,
  tier2Flags,
  topIssueCodes,
} from '@/utils/stationHealthStationPanel';
import { STATION_HEALTH_TIER1_METRIC_IDS } from '@/utils/stationHealthTier1Table';

const HEADING_CLASS = 'text-xs font-medium uppercase text-gray-500';

/**
 * Props for the Tier 1 dimensions column.
 * @example
 * const _ = true;
 */
export interface StationHealthPanelDimensionsProps {
  block: StationHealthDetailWindow | undefined;
  metricLabels: Record<string, string>;
}

/**
 * Column (b): nine Tier 1 dimensions with bar, n / d and band chip.
 *
 * @param props.block - Window block from the detail payload
 * @param props.metricLabels - Registry labels by metric id
 * @example
 * const _ = true;
 */
export function StationHealthPanelDimensions({
  block,
  metricLabels,
}: StationHealthPanelDimensionsProps) {
  const dims = orderedTier1(block, STATION_HEALTH_TIER1_METRIC_IDS);
  return (
    <section
      data-testid="station-health-panel-dimensions"
      aria-label={STATION_HEALTH_PANEL_DIMENSIONS}
    >
      <h3 className={HEADING_CLASS}>{STATION_HEALTH_PANEL_DIMENSIONS}</h3>
      {dims.length === 0 ? (
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          {STATION_HEALTH_PANEL_NO_WINDOW}
        </p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {dims.map((dim) => (
            <li
              key={dim.id}
              data-testid={`station-health-panel-dim-${dim.id}`}
              title={dim.source}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1"
            >
              <span className="truncate">{metricLabels[dim.id] ?? dim.label}</span>
              <span className="flex items-center gap-2 text-xs">
                <span className="tabular-nums text-gray-600 dark:text-gray-300">
                  {dim.numerator} / {dim.denominator}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-medium text-white ${bandFillClass(dim.band)}`}
                  data-testid={`station-health-panel-band-${dim.id}`}
                >
                  {dim.band}
                </span>
              </span>
              <span className="col-span-2 flex items-center gap-2">
                <span
                  className="h-1.5 flex-1 overflow-hidden rounded bg-gray-200 dark:bg-gray-700"
                  aria-hidden="true"
                >
                  <span
                    className={`block h-full ${bandFillClass(dim.band)}`}
                    style={{ width: `${dimensionBarPct(dim)}%` }}
                  />
                </span>
                <span className="w-12 text-right text-xs tabular-nums">
                  {dimensionScoreText(dim)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Props for the products / flags column.
 * @example
 * const _ = true;
 */
export interface StationHealthPanelProductsProps {
  block: StationHealthDetailWindow | undefined;
}

/**
 * Column (c): per-product grades, Tier 2 flags and top issue codes.
 *
 * @param props.block - Window block from the detail payload
 * @example
 * const _ = true;
 */
export function StationHealthPanelProducts({ block }: StationHealthPanelProductsProps) {
  const products = block?.products ?? [];
  const flags = tier2Flags(block?.tier2_counts);
  const issues = topIssueCodes(block?.issue_code_counts);
  return (
    <section
      className="space-y-4 text-sm"
      data-testid="station-health-panel-products"
      aria-label={STATION_HEALTH_PANEL_PRODUCTS}
    >
      <div>
        <h3 className={HEADING_CLASS}>{STATION_HEALTH_PANEL_PRODUCTS}</h3>
        {products.length === 0 ? (
          <p className="mt-1 text-gray-600 dark:text-gray-300">{STATION_HEALTH_NONE}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {products.map((row) => (
              <li
                key={row.product}
                className="flex items-center justify-between gap-2"
                data-testid={`station-health-panel-product-${row.product}`}
              >
                <span className="font-medium uppercase">{row.product}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">
                  {row.actual_count} / {row.expected_count} reports
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-medium text-white ${bandFillClass(row.grade)}`}
                >
                  {row.grade}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className={HEADING_CLASS}>{STATION_HEALTH_PANEL_TIER2}</h3>
        {flags.length === 0 ? (
          <p className="mt-1 text-gray-600 dark:text-gray-300">{STATION_HEALTH_NONE}</p>
        ) : (
          <ul
            className="mt-1 flex flex-wrap gap-1"
            data-testid="station-health-panel-tier2"
          >
            {flags.map((flag) => (
              <li
                key={flag.key}
                className="rounded border border-gray-300 px-1.5 py-0.5 text-xs dark:border-gray-600"
              >
                {flag.key} {flag.value}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className={HEADING_CLASS}>{STATION_HEALTH_PANEL_TOP_ISSUES}</h3>
        {issues.length === 0 ? (
          <p className="mt-1 text-gray-600 dark:text-gray-300">{STATION_HEALTH_NONE}</p>
        ) : (
          <ol className="mt-1 space-y-1" data-testid="station-health-panel-top-issues">
            {issues.map((row) => (
              <li key={row.code} className="flex justify-between gap-2">
                <code className="text-xs">{row.code}</code>
                <span className="tabular-nums text-xs">{row.count}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
