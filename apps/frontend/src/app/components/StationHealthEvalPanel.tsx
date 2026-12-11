/**
 * FR-047 live eval panel for Station health (host for FR-045 snapshot counts).
 */

import { useCallback, useEffect, useState } from 'react';
import {
  fetchStationHealthEvalBenchmark,
  type StationHealthEvalBenchmark,
} from '@/utils/stationHealthApi';
import {
  STATION_HEALTH_EVAL_BREAKDOWN,
  STATION_HEALTH_EVAL_COMPUTED_AT,
  STATION_HEALTH_EVAL_CONVERT_FAIL,
  STATION_HEALTH_EVAL_EMPTY,
  STATION_HEALTH_EVAL_ERROR,
  STATION_HEALTH_EVAL_HEADING,
  STATION_HEALTH_EVAL_INTRO,
  STATION_HEALTH_EVAL_IWXXM_FAIL,
  STATION_HEALTH_EVAL_IWXXM_PASS,
  STATION_HEALTH_EVAL_IWXXM_SKIP,
  STATION_HEALTH_EVAL_LINT,
  STATION_HEALTH_EVAL_LOADING,
  STATION_HEALTH_EVAL_PARTIAL,
  STATION_HEALTH_EVAL_PRODUCTS,
  STATION_HEALTH_EVAL_TOP_CODES,
  STATION_HEALTH_NONE,
} from '@/utils/stationHealthCopy';

/**
 * Join top lint codes for the eval panel.
 *
 * @param snapshot - Eval benchmark payload
 * @returns Display string
 * @example
 * const _ = true;
 */
function formatTopCodes(snapshot: StationHealthEvalBenchmark): string {
  const rows = snapshot.top_lint_codes;
  if (!rows?.length) {
    return STATION_HEALTH_NONE;
  }
  return rows.map((row) => `${row.code} ${row.count}`).join(', ');
}

/**
 * Join product ids for the eval panel.
 *
 * @param snapshot - Eval benchmark payload
 * @returns Display string
 * @example
 * const _ = true;
 */
function formatProducts(snapshot: StationHealthEvalBenchmark): string {
  const products = snapshot.products;
  if (!products?.length) {
    return STATION_HEALTH_NONE;
  }
  return products.join(', ');
}

/**
 * Join product failure breakdown rows.
 *
 * @param snapshot - Eval benchmark payload
 * @returns Display string
 * @example
 * const _ = true;
 */
function formatBreakdown(snapshot: StationHealthEvalBenchmark): string {
  const rows = snapshot.product_breakdown;
  if (!rows?.length) {
    return STATION_HEALTH_NONE;
  }
  return rows
    .map((row) => `${row.product.toUpperCase()} ${row.failure_count}`)
    .join(', ');
}

/**
 * Render FR-045 snapshot counts for Station health.
 *
 * @param props.snapshot - Loaded eval benchmark body
 * @returns Stats definition list
 * @example
 * const _ = true;
 */
function StationHealthEvalStats({
  snapshot,
}: {
  snapshot: StationHealthEvalBenchmark;
}) {
  const iwxxm = snapshot.iwxxm_validation;
  return (
    <dl
      className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-gray-800 dark:text-gray-100"
      data-testid="station-health-eval-stats"
    >
      <dt>{STATION_HEALTH_EVAL_COMPUTED_AT}</dt>
      <dd data-testid="station-health-eval-computed-at">
        {snapshot.computed_at || STATION_HEALTH_EVAL_EMPTY}
      </dd>
      <dt>{STATION_HEALTH_EVAL_PRODUCTS}</dt>
      <dd data-testid="station-health-eval-products">{formatProducts(snapshot)}</dd>
      <dt>{STATION_HEALTH_EVAL_PARTIAL}</dt>
      <dd data-testid="station-health-eval-partial">{snapshot.partial_decode_count}</dd>
      <dt>{STATION_HEALTH_EVAL_LINT}</dt>
      <dd data-testid="station-health-eval-lint">{snapshot.lint_count}</dd>
      <dt>{STATION_HEALTH_EVAL_CONVERT_FAIL}</dt>
      <dd data-testid="station-health-eval-convert">
        {snapshot.convert_failure_count}
      </dd>
      <dt>{STATION_HEALTH_EVAL_IWXXM_PASS}</dt>
      <dd data-testid="station-health-eval-iwxxm-pass">{iwxxm?.pass ?? 0}</dd>
      <dt>{STATION_HEALTH_EVAL_IWXXM_FAIL}</dt>
      <dd data-testid="station-health-eval-iwxxm-fail">{iwxxm?.fail ?? 0}</dd>
      <dt>{STATION_HEALTH_EVAL_IWXXM_SKIP}</dt>
      <dd data-testid="station-health-eval-iwxxm-skip">{iwxxm?.skip ?? 0}</dd>
      <dt>{STATION_HEALTH_EVAL_TOP_CODES}</dt>
      <dd data-testid="station-health-eval-top-codes">{formatTopCodes(snapshot)}</dd>
      <dt>{STATION_HEALTH_EVAL_BREAKDOWN}</dt>
      <dd data-testid="station-health-eval-breakdown">{formatBreakdown(snapshot)}</dd>
    </dl>
  );
}

/**
 * Body under the Live evaluation heading (loading / error / stats).
 *
 * @param props.loading - Fetch in flight
 * @param props.error - Operator error copy
 * @param props.snapshot - Loaded snapshot when ready
 * @returns Panel body nodes
 * @example
 * const _ = true;
 */
function StationHealthEvalBody({
  loading,
  error,
  snapshot,
}: {
  loading: boolean;
  error: string | null;
  snapshot: StationHealthEvalBenchmark | null;
}) {
  if (loading) {
    return (
      <p
        className="mt-3 text-sm text-gray-600"
        data-testid="station-health-eval-loading"
      >
        {STATION_HEALTH_EVAL_LOADING}
      </p>
    );
  }
  if (error) {
    return (
      <p
        className="mt-3 text-sm text-red-700"
        data-testid="station-health-eval-error"
        role="alert"
      >
        {error}
      </p>
    );
  }
  if (!snapshot) {
    return null;
  }
  return <StationHealthEvalStats snapshot={snapshot} />;
}

/**
 * Props for the eval panel.
 * @example
 * const _ = true;
 */
export interface StationHealthEvalPanelProps {
  /** Receives the snapshot once loaded (stat tile one-liner). */
  onLoaded?: (snapshot: StationHealthEvalBenchmark) => void;
}

/**
 * Show the latest FR-045 live-eval snapshot on Station health.
 *
 * @param props.onLoaded - Optional snapshot callback
 * @example
 * const _ = true;
 */
export function StationHealthEvalPanel({ onLoaded }: StationHealthEvalPanelProps = {}) {
  const [snapshot, setSnapshot] = useState<StationHealthEvalBenchmark | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const body = await fetchStationHealthEvalBenchmark({ signal });
        setSnapshot(body);
        onLoaded?.(body);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(STATION_HEALTH_EVAL_ERROR);
        setSnapshot(null);
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [onLoaded],
  );

  /* eslint-disable react-hooks/set-state-in-effect -- mount fetch for eval panel */
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <section
      className="mt-6 max-w-3xl rounded border border-gray-200 p-4 dark:border-gray-700"
      data-testid="station-health-eval-panel"
      aria-labelledby="station-health-eval-heading"
    >
      <h2 id="station-health-eval-heading" className="text-lg font-medium">
        {STATION_HEALTH_EVAL_HEADING}
      </h2>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
        {STATION_HEALTH_EVAL_INTRO}
      </p>
      <StationHealthEvalBody loading={loading} error={error} snapshot={snapshot} />
    </section>
  );
}
