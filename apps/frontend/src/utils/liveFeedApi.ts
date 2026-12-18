/**
 * Client for `GET /api/v1/live-feed`: the reports of the latest live
 * evaluation, newest first, with last-hour totals and the snapshot age.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import { betaJson, betaQuery } from './betaApi';
import { normalizeLiveFeed } from './liveFeedNormalize';
import { cleanFeedSearch } from './liveFeedRows';

/** Reports asked for in one page. */
export const LIVE_FEED_PAGE_SIZE = 50;

/**
 * Result of one report in the feed.
 * @example
 * const _ = true;
 */
export type LiveFeedResult = 'ok' | 'warn' | 'err';

/**
 * Result tab of the feed: all, errors, warnings or late reports.
 * @example
 * const _ = true;
 */
export type LiveFeedResultFilter = '' | 'err' | 'warn' | 'late';

/**
 * What the delay of a report is measured from.
 * @example
 * const _ = true;
 */
export type LiveFeedDelayBasis = 'observation' | 'validity';

/**
 * One report in the feed.
 * @example
 * const _ = true;
 */
export interface LiveFeedItem {
  /** Stable id of the report. */
  id: string;
  /** Display time (HH:MM UTC) or an ISO time. */
  time: string;
  /** Observation or issue time (ISO). */
  observed_at: string;
  /** Time the report was received (ISO), when known. */
  received_at: string | null;
  /** ICAO location indicator. */
  station: string;
  /** Aerodrome name and country, when known. */
  place: string | null;
  /** Report type such as METAR, SPECI or TAF. */
  product: string;
  /** Report text. */
  tac: string;
  /** Conversion result. */
  result: LiveFeedResult;
  /** Number of warnings. */
  warning_count: number;
  /** Whether the report came outside its window; null when unknown. */
  late: boolean | null;
  /** Minutes from the basis time to receipt; negative is before. */
  delay_minutes: number | null;
  /** What the delay is measured from. */
  delay_basis: LiveFeedDelayBasis | null;
  /** Issue sentences for warnings or errors. */
  issues: string[];
}

/**
 * Totals of the last hour.
 * @example
 * const _ = true;
 */
export interface LiveFeedLastHour {
  /** Reports received. */
  reports: number;
  /** Stations that sent them. */
  stations: number;
  /** Reports not converted. */
  errors: number;
  /** Reports with warnings. */
  warnings: number;
  /** Reports received late. */
  late: number;
  /** The snapshot hit its row cap, so the real totals are at least these. */
  capped: boolean;
}

/**
 * Counts for the result tabs under the current search.
 * @example
 * const _ = true;
 */
export interface LiveFeedCounts {
  /** All reports. */
  all: number;
  /** Reports not converted. */
  err: number;
  /** Reports with warnings. */
  warn: number;
  /** Reports received late. */
  late: number;
}

/**
 * Answer of `GET /live-feed`.
 * @example
 * const _ = true;
 */
export interface LiveFeedResponse {
  /** Time of the evaluation snapshot (ISO), or null when none ran. */
  computed_at: string | null;
  /** Age of the snapshot in seconds. */
  age_seconds: number | null;
  /** Time between evaluations in seconds. */
  interval_seconds: number;
  /** Whether the snapshot is older than it should be. */
  stale: boolean;
  /** Hours of reports the feed keeps. */
  retention_hours: number;
  /** Totals of the last hour. */
  last_hour: LiveFeedLastHour;
  /** Counts for the result tabs. */
  counts: LiveFeedCounts;
  /** Reports that match the filters. */
  total: number;
  /** This page of reports, newest first. */
  items: LiveFeedItem[];
}

/**
 * Filters and paging of one feed request.
 * @example
 * const _ = true;
 */
export interface LiveFeedQuery {
  /** Search text: station, place or type. */
  q?: string;
  /** Report type. */
  product?: string;
  /** Result tab. */
  result?: LiveFeedResultFilter;
  /** Exact station. */
  station?: string;
  /** Page size. */
  limit?: number;
  /** Reports to skip. */
  offset?: number;
}

/**
 * Load one page of the live feed. The search loses characters the API
 * refuses, and the answer is normalised so odd JSON cannot break the page.
 * No token is sent: the feed is public.
 *
 * @param query - Filters and paging
 * @param signal - Abort signal
 * @returns The feed page
 * @example
 * const _ = true;
 */
export async function fetchLiveFeed(
  query: LiveFeedQuery,
  signal?: AbortSignal,
): Promise<LiveFeedResponse> {
  const search = betaQuery({
    q: cleanFeedSearch(query.q ?? '').trim(),
    // The URL preset and the type chip use upper case; the API enum is lower case.
    product: query.product?.toLowerCase(),
    result: query.result,
    station: query.station,
    limit: query.limit ?? LIVE_FEED_PAGE_SIZE,
    offset: query.offset ?? 0,
  });
  return normalizeLiveFeed(await betaJson<unknown>(`/live-feed${search}`, { signal }));
}
