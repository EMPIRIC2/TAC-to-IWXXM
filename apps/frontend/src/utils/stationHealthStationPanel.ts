/**
 * Station panel helpers: window tiles, sparkline bars, top issue codes, band colours.
 * [Corpus: product §F39] [Corpus: domain]
 */

import type {
  StationHealthDetailWindow,
  StationHealthSeriesPoint,
  StationTier1Dimension,
} from './stationHealthApi';

/** Window keys shown as grade tiles, in display order. */
export const STATION_HEALTH_PANEL_WINDOWS = [
  { key: '6h', label: '6 h' },
  { key: '1d', label: '1 day' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
] as const;

/**
 * Type `StationHealthPanelWindowKey`.
 * @example
 * const _ = true;
 */
export type StationHealthPanelWindowKey =
  (typeof STATION_HEALTH_PANEL_WINDOWS)[number]['key'];

/**
 * Coerce any string to a panel window key (default 6h).
 *
 * @param key - Page window select value
 * @returns Known window key
 * @example
 * const _ = true;
 */
export function panelWindowKey(key: string): StationHealthPanelWindowKey {
  const match = STATION_HEALTH_PANEL_WINDOWS.find((row) => row.key === key);
  return match ? match.key : '6h';
}

/**
 * Tailwind fill class for a band or grade letter.
 *
 * @param band - Band or grade from the API
 * @returns Background colour class
 * @example
 * const _ = true;
 */
export function bandFillClass(band: string | null | undefined): string {
  switch ((band ?? '').trim().toUpperCase()) {
    case 'A':
      return 'bg-emerald-500';
    case 'B':
      return 'bg-yellow-400';
    case 'C':
    case 'D':
      return 'bg-orange-400';
    case 'F':
    case 'BLACK':
    case 'PINK':
      return 'bg-red-500';
    default:
      return 'bg-gray-300 dark:bg-gray-600';
  }
}

/**
 * One rendered sparkline bar.
 * @example
 * const _ = true;
 */
export interface StationHealthSparklineBar {
  key: string;
  heightPct: number;
  fillClass: string;
  title: string;
}

/**
 * Format a bucket start for captions and titles (UTC day).
 *
 * @param iso - ISO timestamp
 * @returns `DD Mon` or the raw text when unparsable
 * @example
 * const _ = true;
 */
export function formatBucketDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * Map series points to sparkline bars. Null scores draw a short grey stub.
 *
 * @param points - Series points in time order
 * @returns Bars with height percent and colour class
 * @example
 * const _ = true;
 */
export function sparklineBars(
  points: StationHealthSeriesPoint[],
): StationHealthSparklineBar[] {
  return points.map((point) => {
    const score = point.score_pct;
    const hasScore = score != null && !Number.isNaN(score);
    const clamped = hasScore ? Math.min(100, Math.max(0, score)) : 0;
    return {
      key: point.t,
      heightPct: hasScore ? Math.max(4, clamped) : 4,
      fillClass: hasScore ? bandFillClass(point.band) : bandFillClass(null),
      title: hasScore
        ? `${formatBucketDay(point.t)}: ${clamped.toFixed(0)} % (${point.numerator}/${point.denominator})`
        : `${formatBucketDay(point.t)}: no data`,
    };
  });
}

/**
 * Caption with the lowest scored bucket ("Lowest 72 % on 14 Nov").
 *
 * @param points - Series points
 * @returns Caption text
 * @example
 * const _ = true;
 */
export function sparklineCaption(points: StationHealthSeriesPoint[]): string {
  let min: StationHealthSeriesPoint | null = null;
  let scored = 0;
  for (const point of points) {
    if (point.score_pct == null) {
      continue;
    }
    scored += 1;
    if (min === null || point.score_pct < (min.score_pct as number)) {
      min = point;
    }
  }
  if (min === null) {
    return 'No scored days in this window.';
  }
  return `Lowest ${(min.score_pct as number).toFixed(0)} % on ${formatBucketDay(min.t)} (${scored} of ${points.length} days scored).`;
}

/**
 * Accessible summary for the sparkline image.
 *
 * @param points - Series points
 * @returns `aria-label` text
 * @example
 * const _ = true;
 */
export function sparklineAriaLabel(points: StationHealthSeriesPoint[]): string {
  return `METAR availability by day, ${points.length} bars. ${sparklineCaption(points)}`;
}

/**
 * Top issue codes for one window, highest count first.
 *
 * @param counts - Issue code counts
 * @param max - Rows to keep
 * @returns Sorted code/count pairs
 * @example
 * const _ = true;
 */
export function topIssueCodes(
  counts: Record<string, number> | null | undefined,
  max = 3,
): Array<{ code: string; count: number }> {
  return Object.entries(counts ?? {})
    .filter(([, count]) => count > 0)
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
    .slice(0, max);
}

/**
 * Tier 2 flags with a non-zero count, as "key n" rows.
 *
 * @param counts - Tier 2 counts (values may be non-numeric)
 * @returns Display rows
 * @example
 * const _ = true;
 */
export function tier2Flags(
  counts: Record<string, unknown> | null | undefined,
): Array<{ key: string; value: string }> {
  return Object.entries(counts ?? {})
    .filter(([, value]) => value !== 0 && value != null && value !== false)
    .map(([key, value]) => ({ key, value: String(value) }));
}

/**
 * Tier 1 dimension rows for the panel, in canonical metric order.
 *
 * @param block - Detail window block
 * @param order - Metric ids in display order
 * @returns Dimensions present in the block, ordered
 * @example
 * const _ = true;
 */
export function orderedTier1(
  block: StationHealthDetailWindow | undefined,
  order: readonly string[],
): StationTier1Dimension[] {
  const dims = block?.tier1_dimensions ?? [];
  const byId = new Map(dims.map((dim) => [dim.id, dim]));
  const ordered: StationTier1Dimension[] = [];
  for (const id of order) {
    const dim = byId.get(id);
    if (dim) {
      ordered.push(dim);
    }
  }
  return ordered;
}

/**
 * Percent text for a dimension bar ("95 %" or "n/a").
 *
 * @param dim - Dimension row
 * @returns Display text
 * @example
 * const _ = true;
 */
export function dimensionScoreText(dim: StationTier1Dimension): string {
  return dim.score_pct == null ? 'n/a' : `${Number(dim.score_pct).toFixed(0)} %`;
}

/**
 * Bar width for a dimension (0-100).
 *
 * @param dim - Dimension row
 * @returns Width percent
 * @example
 * const _ = true;
 */
export function dimensionBarPct(dim: StationTier1Dimension): number {
  return dim.score_pct == null ? 0 : Math.min(100, Math.max(0, Number(dim.score_pct)));
}
