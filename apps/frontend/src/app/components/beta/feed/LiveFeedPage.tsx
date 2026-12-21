/**
 * Live feed page (`/live-feed`): reports of the live evaluation as they
 * arrive, newest first, with the snapshot freshness, a pause switch, result
 * tabs and an open row with the report text and timing.
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: tests]
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import { BetaApiError } from '@/utils/betaApi';
import {
  BETA_LOAD_FAILED,
  BETA_LOADING_LABEL,
  BETA_RETRY_LABEL,
} from '@/utils/betaPagesCopy';
import { LIVE_FEED_PAGE_SIZE, type LiveFeedResultFilter } from '@/utils/liveFeedApi';
import {
  LIVE_FEED_PAUSE,
  LIVE_FEED_RESUME,
  LIVE_FEED_SHOW_ERRORS,
  LIVE_FEED_SHOWING,
  LIVE_FEED_SUB,
  LIVE_FEED_TITLE,
} from '@/utils/liveFeedCopy';
import {
  cleanFeedSearch,
  LIVE_FEED_DEBOUNCE_MS,
  LIVE_FEED_FIRST_ROWS,
  readFeedUrlPresets,
} from '@/utils/liveFeedRows';
import {
  feedFooter,
  feedLiveText,
  feedTabs,
  feedVerdict,
  fillCopy,
} from '@/utils/liveFeedText';
import { BetaPageFrame, BetaPageHead, BetaVerdict } from '../BetaPrimitives';
import { FeedReports } from './FeedReports';
import { px } from './feedStyle';
import { useLiveFeed, type LiveFeedState } from './useLiveFeed';

/**
 * Props for {@link LiveFeedPage}.
 * @example
 * const _ = true;
 */
export interface LiveFeedPageProps {
  /** Open a page, with an optional query string. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Open a report text in Results. */
  onOpenResults: (tac: string) => void;
}

/**
 * Props for {@link LiveStatus}.
 * @example
 * const _ = true;
 */
interface LiveStatusProps {
  /** Feed state. */
  feed: LiveFeedState;
}

/**
 * Live status with its dot, and the Pause / Resume button.
 *
 * @param props.feed - Feed state
 * @returns Head controls
 * @example
 * const _ = true;
 */
function LiveStatus({ feed }: LiveStatusProps) {
  const failed = feed.error !== null;
  const hollow = feed.paused || failed;
  const fg = hollow ? 'var(--warning-text)' : 'var(--success-text)';
  return (
    <>
      <span
        role="status"
        data-testid="feed-live-status"
        data-paused={feed.paused}
        data-failed={failed}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: px(8),
          minHeight: px(44),
          padding: `0 ${px(4)}`,
          fontWeight: 600,
          color: fg,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: px(10),
            height: px(10),
            borderRadius: '50%',
            boxSizing: 'border-box',
            background: hollow ? 'var(--card)' : 'var(--success-solid)',
            border: `2px solid ${fg}`,
          }}
        />
        {feedLiveText(feed.paused, feed.waiting, feed.fetchedAt, failed)}
      </span>
      <Button
        type="button"
        variant="outline"
        aria-pressed={feed.paused}
        // The design keeps the outline look in both states, hover included.
        className="hover:bg-card hover:text-primary"
        onClick={() => feed.setPaused(!feed.paused)}
        data-testid="feed-pause"
      >
        {feed.paused ? LIVE_FEED_RESUME : LIVE_FEED_PAUSE}
      </Button>
    </>
  );
}

/**
 * Error panel with Try again.
 *
 * @param props.onRetry - Load again
 * @returns Alert panel
 * @example
 * const _ = true;
 */
function FeedError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <BetaVerdict
        tone="bad"
        headingId="feed-error-h"
        head={BETA_LOAD_FAILED}
        testId="feed-error"
        action={
          <Button type="button" onClick={onRetry} data-testid="feed-retry">
            {BETA_RETRY_LABEL}
          </Button>
        }
      />
    </div>
  );
}

/**
 * What "Show N older" does next: show loaded rows, or load the next page.
 *
 * @param feed - Feed state
 * @param revealed - Whether all loaded rows are shown
 * @returns Count for the button and whether it loads a page
 * @example
 * const _ = true;
 */
function nextOlder(
  feed: LiveFeedState,
  revealed: boolean,
): { n: number; load: boolean } {
  const hidden = revealed ? 0 : Math.max(0, feed.items.length - LIVE_FEED_FIRST_ROWS);
  if (hidden > 0) {
    return { n: hidden, load: false };
  }
  const remote = Math.max(0, (feed.data?.total ?? 0) - feed.items.length);
  return { n: Math.min(LIVE_FEED_PAGE_SIZE, remote), load: true };
}

/**
 * Reason of a 422 answer (the API refused the filters), or null.
 *
 * @param error - Last failure
 * @returns Reason from the API, or null
 * @example
 * const _ = true;
 */
function invalidReason(error: Error | null): string | null {
  return error instanceof BetaApiError && error.status === 422 ? error.message : null;
}

/**
 * Move focus to the first newly shown row once "Show N older" has added
 * rows, so focus does not fall back to the page body.
 *
 * @param shown - Rows on screen
 * @returns Call with the row count before the click
 * @example
 * const _ = true;
 */
function useFocusFirstNewRow(shown: number): (from: number) => void {
  const fromRef = useRef<number | null>(null);
  useEffect(() => {
    const from = fromRef.current;
    if (from !== null && shown > from) {
      fromRef.current = null;
      const toggles = document.querySelectorAll<HTMLElement>(
        '[data-testid="feed-row-toggle"]',
      );
      toggles[from]?.focus();
    }
  }, [shown]);
  return useCallback((from: number) => {
    fromRef.current = from;
  }, []);
}

/**
 * What the reports panel shows: rows, the "Show N older" step, the count
 * and the footer text. One rule for all three: the button says how many more
 * rows it will show, the count says rows shown of the total.
 *
 * @param feed - Feed state
 * @param revealed - Whether all loaded rows are shown
 * @param invalid - Reason the API refused the filters, or null
 * @returns Panel values
 * @example
 * const _ = true;
 */
function reportsView(feed: LiveFeedState, revealed: boolean, invalid: string | null) {
  const total = feed.data?.total ?? 0;
  const footer = feed.data ? feedFooter(feed.data) : '';
  if (invalid !== null) {
    return { rows: [], older: { n: 0, load: false }, total, footer };
  }
  const rows = revealed ? feed.items : feed.items.slice(0, LIVE_FEED_FIRST_ROWS);
  return { rows, older: nextOlder(feed, revealed), total, footer };
}

/**
 * Whether to show the empty line.
 *
 * @param feed - Feed state
 * @param invalid - Reason the API refused the filters, or null
 * @returns True when an answer came back with no rows
 * @example
 * const _ = true;
 */
function isEmpty(feed: LiveFeedState, invalid: string | null): boolean {
  return invalid === null && !feed.loading && feed.items.length === 0;
}

/**
 * The Live feed page.
 *
 * @param props.onNavigate - Open a page, with an optional query string
 * @param props.onOpenResults - Open a report text in Results
 * @example
 * const _ = true;
 */
export function LiveFeedPage({ onNavigate, onOpenResults }: LiveFeedPageProps) {
  const [presets] = useState(() => readFeedUrlPresets(window.location.search));
  const [q, setQ] = useState(presets.q);
  const [debouncedQ, setDebouncedQ] = useState(presets.q);
  const [product, setProduct] = useState(presets.product);
  const [result, setResult] = useState<LiveFeedResultFilter>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const feed = useLiveFeed({ q: cleanFeedSearch(debouncedQ), product, result });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), LIVE_FEED_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q]);

  const resetView = () => {
    setRevealed(false);
    setOpenId(null);
  };
  const pickResult = (next: LiveFeedResultFilter) => {
    resetView();
    setResult(next);
  };
  const clearFilters = () => {
    resetView();
    setQ('');
    setDebouncedQ('');
    setProduct('');
    setResult('');
  };
  const invalid = invalidReason(feed.error);
  const { rows, older, total, footer } = reportsView(feed, revealed, invalid);
  const focusFrom = useFocusFirstNewRow(rows.length);
  const data = feed.data;
  const verdict = data ? feedVerdict(data) : null;

  return (
    <BetaPageFrame pageId="feed">
      <BetaPageHead
        pageId="feed"
        title={LIVE_FEED_TITLE}
        sub={LIVE_FEED_SUB}
        actions={<LiveStatus feed={feed} />}
      />
      {feed.error && invalid === null ? <FeedError onRetry={feed.retry} /> : null}
      {!data && feed.loading ? (
        <p role="status" className="bp-panel bp-empty" data-testid="feed-loading">
          {BETA_LOADING_LABEL}
        </p>
      ) : null}
      {verdict ? (
        <BetaVerdict
          tone={verdict.tone}
          headingId="fv-h"
          head={verdict.head}
          sub={verdict.sub}
          testId="feed-verdict"
          action={
            verdict.showErrors ? (
              <Button
                type="button"
                onClick={() => pickResult('err')}
                data-testid="feed-show-errors"
              >
                {LIVE_FEED_SHOW_ERRORS}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {data || invalid !== null ? (
        <FeedReports
          q={q}
          onQ={(next) => {
            resetView();
            setQ(next);
          }}
          searchHint={cleanFeedSearch(q) !== q}
          product={product}
          onClearProduct={() => {
            resetView();
            setProduct('');
          }}
          result={result}
          onResult={pickResult}
          tabs={feedTabs(data)}
          countText={fillCopy(LIVE_FEED_SHOWING, {
            shown: rows.length,
            total,
          })}
          rows={rows}
          openId={openId}
          onToggle={(id) => setOpenId((current) => (current === id ? null : id))}
          moreCount={older.n}
          moreBusy={feed.loadingOlder}
          onMore={() => {
            focusFrom(rows.length);
            setRevealed(true);
            if (older.load) {
              feed.loadOlder();
            }
          }}
          empty={isEmpty(feed, invalid)}
          footer={footer}
          onOpenResults={onOpenResults}
          onNavigate={onNavigate}
          invalid={invalid}
          onClearFilters={clearFilters}
        />
      ) : null}
    </BetaPageFrame>
  );
}
