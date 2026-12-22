/**
 * Load the Station health overview for a period and product, again when
 * they change or when the page asks to reload.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useCallback, useEffect, useState } from 'react';

import { isAbortError } from '@/utils/betaApi';
import {
  fetchHealthOverview,
  type HealthOverview,
  type HealthOverviewQuery,
} from '@/utils/stationHealthOverviewApi';

/**
 * State of the overview load.
 * @example
 * const _ = true;
 */
export interface HealthOverviewState {
  /** Last answer, kept while a new one loads. */
  data: HealthOverview | null;
  /** Whether a load runs. */
  loading: boolean;
  /** Last error, or null. */
  error: unknown;
  /** Load again. */
  reload: () => void;
}

/**
 * Load the overview.
 *
 * @param query - Query, or null to wait (bad custom range)
 * @param token - Bearer token, if signed in
 * @returns Data, loading, error, reload
 * @example
 * const _ = true;
 */
export function useHealthOverview(
  query: HealthOverviewQuery | null,
  token?: string,
): HealthOverviewState {
  const [data, setData] = useState<HealthOverview | null>(null);
  const [done, setDone] = useState<{ req: string; error: unknown } | null>(null);
  const [tick, setTick] = useState(0);
  const key = query === null ? null : JSON.stringify(query);
  const req = key === null ? null : `${tick}|${token ?? ''}|${key}`;

  useEffect(() => {
    if (key === null) {
      return undefined;
    }
    const id = `${tick}|${token ?? ''}|${key}`;
    const controller = new AbortController();
    fetchHealthOverview(
      JSON.parse(key) as HealthOverviewQuery,
      controller.signal,
      token,
    )
      .then((answer) => {
        setData(answer);
        setDone({ req: id, error: null });
      })
      .catch((caught: unknown) => {
        if (!isAbortError(caught)) {
          setDone({ req: id, error: caught });
        }
      });
    return () => controller.abort();
  }, [key, tick, token]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const finished = done !== null && done.req === req;
  return {
    data,
    loading: req !== null && !finished,
    error: finished ? done.error : null,
    reload,
  };
}
