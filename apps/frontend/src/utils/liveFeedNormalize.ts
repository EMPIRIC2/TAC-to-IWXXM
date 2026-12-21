/**
 * Make any `GET /live-feed` answer safe to draw: every field gets a value
 * of the type the page expects, so top-level nulls, a missing `last_hour`,
 * `items: null` or a report without a time or station cannot break it.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import type {
  LiveFeedDelayBasis,
  LiveFeedItem,
  LiveFeedResponse,
  LiveFeedResult,
} from './liveFeedTypes';

/** Snapshot interval the API documents (about every 15 minutes). */
const DEFAULT_INTERVAL_SECONDS = 900;

/** Loose JSON object. */
type Loose = Record<string, unknown>;

/**
 * The value as an object, or an empty object.
 *
 * @param value - Any JSON value
 * @returns Object
 * @example
 * const _ = true;
 */
export function asRecord(value: unknown): Loose {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Loose)
    : {};
}

/**
 * The value when it is text, else the fallback.
 *
 * @param value - Any JSON value
 * @param fallback - Text to use otherwise
 * @returns Text
 */
function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * The value when it is text, else null.
 *
 * @param value - Any JSON value
 * @returns Text or null
 */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * The value when it is a finite number, else null.
 *
 * @param value - Any JSON value
 * @returns Number or null
 */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * The value when it is a count (a finite number of 0 or more), else 0.
 *
 * @param value - Any JSON value
 * @returns Count
 */
function count(value: unknown): number {
  const n = numberOrNull(value);
  return n !== null && n >= 0 ? n : 0;
}

/**
 * The value when it is true or false, else null.
 *
 * @param value - Any JSON value
 * @returns Boolean or null
 */
function boolOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/**
 * Result of a report; an unknown value counts as a warning, never as
 * "Converted".
 *
 * @param value - Any JSON value
 * @returns Result
 */
function result(value: unknown): LiveFeedResult {
  return value === 'ok' || value === 'err' ? value : 'warn';
}

/**
 * Delay basis of a report, or null.
 *
 * @param value - Any JSON value
 * @returns Basis or null
 */
function basis(value: unknown): LiveFeedDelayBasis | null {
  return value === 'observation' || value === 'validity' ? value : null;
}

/**
 * One report with a value for every field.
 *
 * @param raw - Report from the API
 * @param index - Place in the page, for an id when the API sent none
 * @returns Report
 * @example
 * const _ = true;
 */
export function normalizeFeedItem(raw: unknown, index: number): LiveFeedItem {
  const item = asRecord(raw);
  const station = text(item.station);
  const product = text(item.product);
  const observedAt = text(item.observed_at);
  const issues = Array.isArray(item.issues) ? item.issues : [];
  return {
    id: text(item.id) || `${station}|${product}|${observedAt}|${index}`,
    time: text(item.time),
    observed_at: observedAt,
    received_at: textOrNull(item.received_at),
    station,
    place: textOrNull(item.place),
    product,
    tac: text(item.tac),
    result: result(item.result),
    warning_count: count(item.warning_count),
    late: boolOrNull(item.late),
    delay_minutes: numberOrNull(item.delay_minutes),
    delay_basis: basis(item.delay_basis),
    issues: issues.filter((issue): issue is string => typeof issue === 'string'),
  };
}

/**
 * A feed answer with a value for every field.
 *
 * @param raw - Answer from the API
 * @returns Answer
 * @example
 * const _ = true;
 */
export function normalizeLiveFeed(raw: unknown): LiveFeedResponse {
  const body = asRecord(raw);
  const hour = asRecord(body.last_hour);
  const counts = asRecord(body.counts);
  const items = (Array.isArray(body.items) ? body.items : []).map(normalizeFeedItem);
  const interval = numberOrNull(body.interval_seconds);
  return {
    computed_at: textOrNull(body.computed_at),
    age_seconds: numberOrNull(body.age_seconds),
    interval_seconds:
      interval !== null && interval > 0 ? interval : DEFAULT_INTERVAL_SECONDS,
    stale: body.stale === true,
    retention_hours: count(body.retention_hours),
    last_hour: {
      reports: count(hour.reports),
      stations: count(hour.stations),
      errors: count(hour.errors),
      warnings: count(hour.warnings),
      late: count(hour.late),
      capped: hour.capped === true,
    },
    counts: {
      all: count(counts.all),
      err: count(counts.err),
      warn: count(counts.warn),
      late: count(counts.late),
    },
    total: typeof body.total === 'number' ? count(body.total) : items.length,
    items,
  };
}
