/**
 * Data hook of the Live feed: loads the first page for the filters, polls
 * it every 60 s, holds new reports while paused, and loads older pages.
 * Aborted requests are ignored.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { isAbortError } from '@/utils/betaApi';
import {
  fetchLiveFeed,
  LIVE_FEED_PAGE_SIZE,
  type LiveFeedItem,
  type LiveFeedResponse,
  type LiveFeedResultFilter,
} from '@/utils/liveFeedApi';
import {
  appendFeedItems,
  countNewItems,
  LIVE_FEED_POLL_MS,
  mergeFeedItems,
} from '@/utils/liveFeedRows';

/**
 * Filters of the feed (search text already debounced).
 * @example
 * const _ = true;
 */
export interface LiveFeedFilters {
  /** Search text. */
  q: string;
  /** Report type. */
  product: string;
  /** Result tab. */
  result: LiveFeedResultFilter;
}

/**
 * State and actions returned by {@link useLiveFeed}.
 * @example
 * const _ = true;
 */
export interface LiveFeedState {
  /** Last answer on screen, or null before the first one. */
  data: LiveFeedResponse | null;
  /** Reports on screen, newest first. */
  items: LiveFeedItem[];
  /** True until the first answer for the current filters arrives. */
  loading: boolean;
  /** Last failure, or null. */
  error: Error | null;
  /** Whether the list is paused. */
  paused: boolean;
  /** New reports waiting while paused. */
  waiting: number;
  /** Time the answer on screen arrived. */
  fetchedAt: Date | null;
  /** True while an older page loads. */
  loadingOlder: boolean;
  /** Pause or resume the list. */
  setPaused: (paused: boolean) => void;
  /** Load the next older page. */
  loadOlder: () => void;
  /** Load the first page again after an error. */
  retry: () => void;
}

/**
 * Make sure a caught value is an Error.
 *
 * @param error - Caught value
 * @returns Error
 * @example
 * const _ = true;
 */
function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Load and poll the live feed.
 *
 * @param filters - Search, report type and result tab
 * @returns Feed state and actions
 * @example
 * const _ = true;
 */
export function useLiveFeed(filters: LiveFeedFilters): LiveFeedState {
  const { q, product, result } = filters;
  const [data, setData] = useState<LiveFeedResponse | null>(null);
  const [items, setItems] = useState<LiveFeedItem[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [paused, setPausedState] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [reload, setReload] = useState(0);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const [olderKey, setOlderKey] = useState<string | null>(null);
  const key = JSON.stringify([q, product, result, reload]);
  const itemsRef = useRef<LiveFeedItem[]>([]);
  const pausedRef = useRef(false);
  const pendingRef = useRef<LiveFeedResponse | null>(null);
  const olderCtl = useRef<AbortController | null>(null);

  const show = useCallback((response: LiveFeedResponse, merge: boolean) => {
    const next = merge
      ? mergeFeedItems(response.items, itemsRef.current)
      : response.items;
    itemsRef.current = next;
    pendingRef.current = null;
    setItems(next);
    setData(response);
    setFetchedAt(new Date());
    setWaiting(0);
    setError(null);
  }, []);

  useEffect(() => {
    let mainCtl: AbortController | null = null;
    const run = (poll: boolean) => {
      mainCtl?.abort();
      const ctl = new AbortController();
      mainCtl = ctl;
      fetchLiveFeed(
        { q, product, result, limit: LIVE_FEED_PAGE_SIZE, offset: 0 },
        ctl.signal,
      )
        .then((response) => {
          if (ctl.signal.aborted) {
            return;
          }
          if (poll && pausedRef.current) {
            pendingRef.current = response;
            setWaiting(countNewItems(response.items, itemsRef.current));
            setError(null);
            return;
          }
          show(response, poll);
        })
        .catch((caught: unknown) => {
          if (!isAbortError(caught)) {
            setError(asError(caught));
          }
        })
        .finally(() => {
          if (!ctl.signal.aborted) {
            setSettledKey(key);
          }
        });
    };
    run(false);
    const timer = setInterval(() => run(true), LIVE_FEED_POLL_MS);
    return () => {
      clearInterval(timer);
      mainCtl?.abort();
      olderCtl.current?.abort();
    };
  }, [q, product, result, key, show]);

  const setPaused = useCallback(
    (next: boolean) => {
      pausedRef.current = next;
      setPausedState(next);
      if (!next && pendingRef.current) {
        show(pendingRef.current, true);
      }
    },
    [show],
  );

  const loadOlder = useCallback(() => {
    olderCtl.current?.abort();
    const ctl = new AbortController();
    olderCtl.current = ctl;
    setOlderKey(key);
    const offset = itemsRef.current.length;
    fetchLiveFeed(
      { q, product, result, limit: LIVE_FEED_PAGE_SIZE, offset },
      ctl.signal,
    )
      .then((response) => {
        if (ctl.signal.aborted) {
          return;
        }
        const next = appendFeedItems(itemsRef.current, response.items);
        itemsRef.current = next;
        setItems(next);
      })
      .catch((caught: unknown) => {
        if (!isAbortError(caught)) {
          setError(asError(caught));
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) {
          setOlderKey(null);
        }
      });
  }, [q, product, result, key]);

  const retry = useCallback(() => setReload((n) => n + 1), []);

  return {
    data,
    items,
    loading: settledKey !== key,
    error,
    paused,
    waiting,
    fetchedAt,
    loadingOlder: olderKey === key,
    setPaused,
    loadOlder,
    retry,
  };
}
