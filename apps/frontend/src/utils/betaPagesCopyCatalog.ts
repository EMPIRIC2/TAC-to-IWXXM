/**
 * Every operator-visible string of the Beta pages (Live map, Live feed and
 * Station health), for the copy guard scans.
 * [Corpus: ui-style] [Corpus: tests]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { BETA_PAGES_COPY } from './betaPagesCopy';
import { LIVE_FEED_COPY } from './liveFeedCopy';
import { LIVE_MAP_PAGE_COPY } from './liveMapPageCopy';
import { STATION_HEALTH_PAGE_COPY } from './stationHealthPageCopy';

/**
 * All Beta page copy entries.
 * @example
 * const _ = true;
 */
export const BETA_PAGES_COPY_CATALOG: OperatorVisibleCopyEntry[] = [
  ...BETA_PAGES_COPY,
  ...LIVE_MAP_PAGE_COPY,
  ...LIVE_FEED_COPY,
  ...STATION_HEALTH_PAGE_COPY,
];
