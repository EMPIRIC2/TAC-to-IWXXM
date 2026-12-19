/**
 * One report row of the Live feed: a button that opens the report text,
 * the note, the timing and the actions, as the design's `.frow` / `.fdet`.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { useState } from 'react';

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import type { LiveFeedItem } from '@/utils/liveFeedApi';
import {
  LIVE_FEED_COPY_FAILED,
  LIVE_FEED_COPY_OK,
  LIVE_FEED_COPY_TAC,
  LIVE_FEED_LATE,
  LIVE_FEED_OPEN_RESULTS,
  LIVE_FEED_STATION_HEALTH,
  LIVE_FEED_TIME_UNKNOWN,
} from '@/utils/liveFeedCopy';
import { feedRowTime } from '@/utils/liveFeedRows';
import { feedDelay, feedNote, feedResultLook } from '@/utils/liveFeedText';
import { Chevron } from '../BetaIcons';
import { px } from './feedStyle';

/**
 * Props for {@link FeedRow}.
 * @example
 * const _ = true;
 */
export interface FeedRowProps {
  /** Report. */
  item: LiveFeedItem;
  /** Whether the row is open. */
  open: boolean;
  /** Open or close the row. */
  onToggle: () => void;
  /** Open the report text in Results. */
  onOpenResults: (tac: string) => void;
  /** Open a page with a query string. */
  onNavigate: (view: AppView, search?: string) => void;
}

/** Result of the last copy. */
type CopyState = 'ok' | 'fail' | null;

/**
 * Copy text to the clipboard.
 *
 * @param text - Text to copy
 * @returns True when the copy worked
 * @example
 * const _ = true;
 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Open part of a row: report text, note, timing and actions.
 *
 * @param props - Row props
 * @returns Detail block
 * @example
 * const _ = true;
 */
function FeedRowDetail({ item, onOpenResults, onNavigate }: FeedRowProps) {
  const [copied, setCopied] = useState<CopyState>(null);
  const station = encodeURIComponent(item.station);
  return (
    <div
      className="bp-fdet bp-reveal"
      id={`feed-det-${item.id}`}
      style={{ minWidth: 0 }}
      data-testid="feed-row-detail"
    >
      <p
        className="bp-mono"
        data-testid="feed-row-tac"
        style={{
          margin: 0,
          padding: px(12),
          background: 'var(--background)',
          border: '1px solid var(--rule)',
          lineHeight: 1.7,
          overflowWrap: 'anywhere',
        }}
      >
        {item.tac}
      </p>
      <p
        className="bp-fg-secondary"
        style={{ margin: 0, overflowWrap: 'anywhere' }}
        data-testid="feed-row-note"
      >
        {feedNote(item)}
      </p>
      <p className="bp-small" style={{ margin: 0 }} data-testid="feed-row-delay">
        {feedDelay(item)}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: px(8) }}>
        <Button
          type="button"
          data-testid="feed-open-results"
          onClick={() => onOpenResults(item.tac)}
        >
          {LIVE_FEED_OPEN_RESULTS}
        </Button>
        <Button
          type="button"
          variant="outline"
          data-testid="feed-station-health"
          onClick={() => onNavigate('stations', `?station=${station}`)}
        >
          {LIVE_FEED_STATION_HEALTH}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-testid="feed-copy-tac"
          onClick={() => {
            void copyText(item.tac).then((ok) => setCopied(ok ? 'ok' : 'fail'));
          }}
        >
          {LIVE_FEED_COPY_TAC}
        </Button>
      </div>
      <p
        role="status"
        className={copied === 'fail' ? 'bp-err' : 'bp-small'}
        style={{ margin: 0 }}
        data-testid="feed-copy-status"
      >
        {copied === 'ok'
          ? LIVE_FEED_COPY_OK
          : copied === 'fail'
            ? LIVE_FEED_COPY_FAILED
            : ''}
      </p>
    </div>
  );
}

/** Long codes stay inside their column. */
const CLIP = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } as const;

/**
 * Time column: HH:MM, or a dash with "time unknown" for screen readers.
 *
 * @param props.time - `time` field of the report
 * @returns Time text
 * @example
 * const _ = true;
 */
function RowTime({ time }: { time: string }) {
  const clock = feedRowTime(time);
  if (clock !== null) {
    return <>{clock}</>;
  }
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="bp-sr">{LIVE_FEED_TIME_UNKNOWN}</span>
    </>
  );
}

/**
 * One report row.
 *
 * @param props - Row props
 * @returns List item
 * @example
 * const _ = true;
 */
export function FeedRow(props: FeedRowProps) {
  const { item, open, onToggle } = props;
  const look = feedResultLook(item);
  return (
    <li
      data-testid="feed-row"
      data-id={item.id}
      data-result={item.result}
      style={{
        minWidth: 0,
        borderTop: '1px solid var(--rule)',
        borderLeft: `4px solid ${look.edge}`,
      }}
    >
      <button
        type="button"
        className="bp-acc bp-frow"
        aria-expanded={open}
        aria-controls={open ? `feed-det-${item.id}` : undefined}
        onClick={onToggle}
        data-testid="feed-row-toggle"
      >
        <span
          className="bp-mono bp-fg-muted"
          style={{ flex: `0 0 ${px(48)}` }}
          data-testid="feed-row-time"
        >
          <RowTime time={item.time} />
        </span>
        <span
          className="bp-mono"
          style={{ flex: `0 0 ${px(48)}`, fontWeight: 600, ...CLIP }}
        >
          {item.station}
        </span>
        <span
          className="bp-tag bp-tone-neutral"
          style={{ ...CLIP, minWidth: px(58), maxWidth: px(120) }}
        >
          {item.product}
        </span>
        <span
          className="bp-fplace bp-fg-muted"
          style={{
            flex: '1 1 0',
            minWidth: 0,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            fontWeight: 400,
          }}
        >
          {item.place ?? ''}
        </span>
        {item.late === true ? (
          <span className="bp-tag bp-tone-bad" data-testid="feed-row-late">
            <span aria-hidden="true">▼ </span>
            {LIVE_FEED_LATE}
          </span>
        ) : null}
        <span
          className={`bp-fres ${look.fg}`}
          style={{ flex: `0 0 ${px(128)}`, fontWeight: 600 }}
          data-testid="feed-row-result"
        >
          <span aria-hidden="true">{look.mark} </span>
          {look.text}
        </span>
        <Chevron />
      </button>
      {open ? <FeedRowDetail {...props} /> : null}
    </li>
  );
}
