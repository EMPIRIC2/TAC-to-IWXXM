/**
 * Station health Beta page period: the Period select, the custom date range
 * and the line under the title that names the period in UTC.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import type { HealthOverviewQuery, HealthWindow } from './stationHealthOverviewApi';
import { SH } from './stationHealthPageCopy';

/**
 * Period choice: a window or a custom range.
 * @example
 * const _ = true;
 */
export type HealthPeriod = HealthWindow | 'custom';

/** Period choices in select order. */
export const PERIOD_ORDER: readonly HealthPeriod[] = [
  '6h',
  '1d',
  '30d',
  '90d',
  'custom',
];

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Two-digit number.
 *
 * @param n - Number
 * @returns Text
 * @example
 * const _ = true;
 */
function two(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * "16 Dec" or "16 Dec 2026" in UTC.
 *
 * @param d - Date
 * @param year - Add the year
 * @returns Text
 * @example
 * const _ = true;
 */
export function utcDay(d: Date, year: boolean): string {
  const text = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return year ? `${text} ${d.getUTCFullYear()}` : text;
}

/**
 * "18:00" in UTC.
 *
 * @param d - Date
 * @returns Text
 * @example
 * const _ = true;
 */
export function utcTime(d: Date): string {
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

/**
 * "16 Dec 2026, 12:00 UTC".
 *
 * @param iso - ISO time
 * @returns Text, or the input when it is not a time
 * @example
 * const _ = true;
 */
export function utcStamp(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${utcDay(d, true)}, ${utcTime(d)} UTC`;
}

/**
 * Period range in words, as the design writes it.
 *
 * @param period - Period choice
 * @param range - Range from the API, or null before it loads
 * @returns Text such as "17 Nov to 16 Dec 2026 · UTC"
 * @example
 * const _ = true;
 */
export function rangeText(
  period: HealthPeriod,
  range: { start: string; end: string } | null,
): string {
  if (!range) {
    return period === 'custom' ? SH.rangeChoose : '';
  }
  const a = new Date(range.start);
  const b = new Date(range.end);
  if (period === '6h' && utcDay(a, true) === utcDay(b, true)) {
    return `${utcDay(a, true)}, ${utcTime(a)} to ${utcTime(b)} UTC`;
  }
  if (period === '6h' || period === '1d') {
    return `${utcDay(a, false)} ${utcTime(a)} to ${utcDay(b, false)} ${utcTime(b)} UTC`;
  }
  const end = utcTime(b) === '00:00' && b > a ? new Date(b.getTime() - 1) : b;
  const sameYear = a.getUTCFullYear() === end.getUTCFullYear();
  return `${utcDay(a, !sameYear)} to ${utcDay(end, true)} · UTC`;
}

/**
 * Name of the period for the verdict line.
 *
 * @param period - Period choice
 * @returns Text such as "Last 30 days"
 * @example
 * const _ = true;
 */
export function periodName(period: HealthPeriod): string {
  return period === 'custom' ? SH.chosenDates : SH.periods[period];
}

/**
 * Today as YYYY-MM-DD in UTC.
 *
 * @param now - Current time
 * @returns Date text
 * @example
 * const _ = true;
 */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Error of a custom range, or null when it is good.
 *
 * @param from - Start date
 * @param to - End date
 * @returns Message or null
 * @example
 * const _ = true;
 */
export function rangeError(from: string, to: string): string | null {
  return from && to && from <= to ? null : SH.rangeOrder;
}

/**
 * Overview query for a period, range and product.
 *
 * @param period - Period choice
 * @param from - Custom start
 * @param to - Custom end
 * @param product - metar, taf or empty
 * @returns Query
 * @example
 * const _ = true;
 */
export function overviewQuery(
  period: HealthPeriod,
  from: string,
  to: string,
  product: string,
): HealthOverviewQuery {
  const base = product ? { product } : {};
  return period === 'custom' ? { ...base, from, to } : { ...base, window: period };
}
