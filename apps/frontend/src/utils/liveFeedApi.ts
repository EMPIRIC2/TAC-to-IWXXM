/**
 * Client for `GET /api/v1/live-feed`: the reports of the latest live
 * evaluation, newest first, with last-hour totals and the snapshot age.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import { betaJson, betaQuery } from './betaApi';
import { normalizeLiveFeed } from './liveFeedNormalize';
import { cleanFeedSearch } from './liveFeedRows';

import type { LiveFeedResponse, LiveFeedQuery } from './liveFeedTypes';

export type {
  LiveFeedResult,
  LiveFeedResultFilter,
  LiveFeedDelayBasis,
  LiveFeedItem,
  LiveFeedLastHour,
  LiveFeedCounts,
  LiveFeedResponse,
  LiveFeedQuery,
} from './liveFeedTypes';

/** Reports asked for in one page. */
export const LIVE_FEED_PAGE_SIZE = 50;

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
