/**
 * Reports panel of the Live feed: search, result tabs, count, rows,
 * "Show N older", the empty line and the freshness footer.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import type { LiveFeedItem, LiveFeedResultFilter } from '@/utils/liveFeedApi';
import { LIVE_FEED_SEARCH_MAX } from '@/utils/liveFeedRows';
import {
  LIVE_FEED_CLEAR_FILTERS,
  LIVE_FEED_EMPTY,
  LIVE_FEED_INVALID,
  LIVE_FEED_PRODUCT_CLEAR,
  LIVE_FEED_PRODUCT_FILTER,
  LIVE_FEED_REPORTS,
  LIVE_FEED_SEARCH_HINT,
  LIVE_FEED_SEARCH_LABEL,
  LIVE_FEED_SEARCH_PLACEHOLDER,
  LIVE_FEED_SHOW_OLDER,
  LIVE_FEED_TABS_LABEL,
} from '@/utils/liveFeedCopy';
import { fillCopy, type FeedTab } from '@/utils/liveFeedText';
import { BetaSegGroup } from '../BetaControls';
import { CloseIcon } from '../BetaIcons';
import { FeedRow } from './FeedRow';
import { px } from './feedStyle';

/**
 * Props for {@link FeedReports}.
 * @example
 * const _ = true;
 */
export interface FeedReportsProps {
  /** Search text. */
  q: string;
  /** Change the search text. */
  onQ: (q: string) => void;
  /** Show the hint that some search characters are not searched. */
  searchHint: boolean;
  /** Report type filter from the URL, or an empty string. */
  product: string;
  /** Clear the report type filter. */
  onClearProduct: () => void;
  /** Result tab. */
  result: LiveFeedResultFilter;
  /** Pick a result tab. */
  onResult: (result: LiveFeedResultFilter) => void;
  /** Tabs with counts. */
  tabs: readonly FeedTab[];
  /** "Showing X of Y" text. */
  countText: string;
  /** Rows to show. */
  rows: readonly LiveFeedItem[];
  /** Id of the open row. */
  openId: string | null;
  /** Open or close a row. */
  onToggle: (id: string) => void;
  /** Number for "Show N older", or 0 to hide the button. */
  moreCount: number;
  /** Show older reports. */
  onMore: () => void;
  /** True while older reports load. */
  moreBusy: boolean;
  /** Show the empty line. */
  empty: boolean;
  /** Freshness footer. */
  footer: string;
  /** Open a report in Results. */
  onOpenResults: (tac: string) => void;
  /** Open a page with a query string. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Reason the API refused the filters, or null. */
  invalid: string | null;
  /** Clear the search, type and result tab. */
  onClearFilters: () => void;
}

/**
 * Message in the list area when the API refused the filters, with a way
 * out that keeps the toolbar on screen.
 *
 * @param props.detail - Reason from the API
 * @param props.onClear - Clear the filters
 * @returns Message block
 * @example
 * const _ = true;
 */
function FeedInvalid({ detail, onClear }: { detail: string; onClear: () => void }) {
  return (
    <div
      role="alert"
      className="bp-rule-top"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: px(12),
        padding: `${px(12)} ${px(16)}`,
      }}
      data-testid="feed-invalid"
    >
      <p
        className="bp-err"
        style={{ margin: 0, overflowWrap: 'anywhere', minWidth: 0 }}
      >
        {fillCopy(LIVE_FEED_INVALID, { detail })}
      </p>
      <Button
        type="button"
        variant="outline"
        onClick={onClear}
        data-testid="feed-clear-filters"
      >
        {LIVE_FEED_CLEAR_FILTERS}
      </Button>
    </div>
  );
}

/**
 * Search box, report type filter, tabs and count.
 *
 * @param props - Panel props
 * @returns Toolbar
 * @example
 * const _ = true;
 */
function FeedBar({
  q,
  onQ,
  searchHint,
  product,
  onClearProduct,
  result,
  onResult,
  tabs,
  countText,
}: FeedReportsProps) {
  return (
    <div className="bp-bar">
      <input
        className="bp-in"
        type="search"
        aria-label={LIVE_FEED_SEARCH_LABEL}
        placeholder={LIVE_FEED_SEARCH_PLACEHOLDER}
        value={q}
        maxLength={LIVE_FEED_SEARCH_MAX}
        aria-describedby={searchHint ? 'feed-search-hint' : undefined}
        onChange={(event) => onQ(event.target.value)}
        style={{ width: px(220), maxWidth: '100%' }}
        data-testid="feed-search"
      />
      {searchHint ? (
        <span id="feed-search-hint" className="bp-small" data-testid="feed-search-hint">
          {LIVE_FEED_SEARCH_HINT}
        </span>
      ) : null}
      {product ? (
        <Button
          type="button"
          variant="outline"
          aria-label={fillCopy(LIVE_FEED_PRODUCT_CLEAR, { product })}
          onClick={onClearProduct}
          data-testid="feed-product-clear"
        >
          {fillCopy(LIVE_FEED_PRODUCT_FILTER, { product })}
          <CloseIcon size={14} />
        </Button>
      ) : null}
      <BetaSegGroup
        label={LIVE_FEED_TABS_LABEL}
        options={tabs}
        value={result}
        onChange={onResult}
        testIdPrefix="feed-tab"
      />
      <span className="bp-grow" />
      <span className="bp-small" data-testid="feed-count">
        {countText}
      </span>
    </div>
  );
}

/**
 * The reports panel.
 *
 * @param props - Panel props
 * @returns Section
 * @example
 * const _ = true;
 */
export function FeedReports(props: FeedReportsProps) {
  const { rows, openId, onToggle, moreCount, onMore, moreBusy, empty, footer } = props;
  const invalid = props.invalid;
  return (
    <section
      aria-label={LIVE_FEED_REPORTS}
      className="bp-panel"
      data-testid="feed-reports"
    >
      <FeedBar {...props} />
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="feed-list">
        {rows.map((item) => (
          <FeedRow
            key={item.id}
            item={item}
            open={openId === item.id}
            onToggle={() => onToggle(item.id)}
            onOpenResults={props.onOpenResults}
            onNavigate={props.onNavigate}
          />
        ))}
      </ul>
      {invalid !== null ? (
        <FeedInvalid detail={invalid} onClear={props.onClearFilters} />
      ) : null}
      {moreCount > 0 ? (
        <div className="bp-rule-top" style={{ padding: `${px(10)} ${px(16)}` }}>
          <Button
            type="button"
            variant="outline"
            disabled={moreBusy}
            aria-busy={moreBusy}
            onClick={onMore}
            data-testid="feed-show-older"
          >
            {fillCopy(LIVE_FEED_SHOW_OLDER, { n: moreCount })}
          </Button>
        </div>
      ) : null}
      {empty ? (
        <p className="bp-empty" data-testid="feed-empty">
          {LIVE_FEED_EMPTY}
        </p>
      ) : null}
      <p className="bp-foot" data-testid="feed-footer">
        {footer}
      </p>
    </section>
  );
}
