/**
 * Pure list helpers of the Live feed: merge pages, count new reports while
 * paused, format UTC clock times and read the URL presets.
 * [Corpus: fr FR-090..FR-097] [Corpus: ui-style]
 */

import type { LiveFeedItem } from './liveFeedTypes';

/** Rows shown before "Show N older". */
export const LIVE_FEED_FIRST_ROWS = 6;

/** Time between two polls while the page is open. */
export const LIVE_FEED_POLL_MS = 60_000;

/** Wait after the last key press before the search runs. */
export const LIVE_FEED_DEBOUNCE_MS = 250;

/** Longest search the API takes. */
export const LIVE_FEED_SEARCH_MAX = 32;

/** Report types the API filters on (upper case, as the URL and chip show them). */
export const LIVE_FEED_PRODUCTS: readonly string[] = [
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'VONA',
];

/** ICAO location indicator. */
const ICAO_RE = /^[A-Z][A-Z0-9]{3}$/;

/**
 * Search text the API takes: letters, digits and spaces, at most 32.
 *
 * @param q - Text the operator typed
 * @returns Clean text
 * @example
 * const _ = true;
 */
export function cleanFeedSearch(q: string): string {
  return q.replace(/[^A-Za-z0-9 ]/g, '').slice(0, LIVE_FEED_SEARCH_MAX);
}

/**
 * Put a fresh first page in front of the reports already loaded, without
 * duplicates.
 *
 * @param head - Fresh first page
 * @param loaded - Reports already loaded
 * @returns Merged list
 * @example
 * const _ = true;
 */
export function mergeFeedItems(
  head: readonly LiveFeedItem[],
  loaded: readonly LiveFeedItem[],
): LiveFeedItem[] {
  const ids = new Set(head.map((item) => item.id));
  return [...head, ...loaded.filter((item) => !ids.has(item.id))];
}

/**
 * Add an older page after the reports already loaded, without duplicates.
 *
 * @param loaded - Reports already loaded
 * @param older - Older page
 * @returns Joined list
 * @example
 * const _ = true;
 */
export function appendFeedItems(
  loaded: readonly LiveFeedItem[],
  older: readonly LiveFeedItem[],
): LiveFeedItem[] {
  const ids = new Set(loaded.map((item) => item.id));
  return [...loaded, ...older.filter((item) => !ids.has(item.id))];
}

/**
 * Count reports of a fresh page that are not on screen.
 *
 * @param fresh - Fresh first page
 * @param shown - Reports on screen
 * @returns Number of new reports
 * @example
 * const _ = true;
 */
export function countNewItems(
  fresh: readonly LiveFeedItem[],
  shown: readonly LiveFeedItem[],
): number {
  const ids = new Set(shown.map((item) => item.id));
  return fresh.filter((item) => !ids.has(item.id)).length;
}

/**
 * Two-digit text of a number.
 *
 * @param value - Number from 0 to 99
 * @returns Padded text
 * @example
 * const _ = true;
 */
function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * HH:MM (or HH:MM:SS) of a date in UTC.
 *
 * @param date - Date
 * @param seconds - Add the seconds
 * @returns Clock text
 * @example
 * const _ = true;
 */
export function formatUtcClock(date: Date, seconds = false): string {
  const base = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  return seconds ? `${base}:${pad(date.getUTCSeconds())}` : base;
}

/**
 * HH:MM UTC of an ISO time, or the text itself when it is not a time.
 *
 * @param iso - ISO time
 * @returns Clock text
 * @example
 * const _ = true;
 */
export function isoClock(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatUtcClock(date);
}

/**
 * Time column of a row: the API's HH:MM as it is, else the HH:MM of the
 * ISO time it sent, else null when the time is missing or not a time.
 *
 * @param time - `time` field of the report
 * @returns HH:MM text, or null when unknown
 * @example
 * const _ = true;
 */
export function feedRowTime(time: string): string | null {
  if (/^\d{2}:\d{2}$/.test(time)) {
    return time;
  }
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? null : formatUtcClock(date);
}

/**
 * Presets read from the page URL.
 * @example
 * const _ = true;
 */
export interface LiveFeedUrlPresets {
  /** Search text from `?station=`. */
  q: string;
  /** Report type from `?product=`. */
  product: string;
}

/**
 * Read `?station=` and `?product=` from a query string. A station that is
 * not an ICAO code and a type the API does not know are dropped, so a bad
 * link cannot make every request fail.
 *
 * @param search - `window.location.search`
 * @returns Search text (station, upper case) and report type (upper case)
 * @example
 * const _ = true;
 */
export function readFeedUrlPresets(search: string): LiveFeedUrlPresets {
  const params = new URLSearchParams(search);
  const station = (params.get('station') ?? '').trim().toUpperCase();
  const product = (params.get('product') ?? '').trim().toUpperCase();
  return {
    q: ICAO_RE.test(station) ? station : '',
    product: LIVE_FEED_PRODUCTS.includes(product) ? product : '',
  };
}
