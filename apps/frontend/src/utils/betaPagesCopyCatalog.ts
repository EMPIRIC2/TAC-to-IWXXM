/**
 * Every operator-visible string of the Beta pages (Live map, Live feed,
 * Station health, Dissemination, WIS2 setup), for the copy guard scans.
 * [Corpus: ui-style] [Corpus: tests]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { BETA_PAGES_COPY } from './betaPagesCopy';
import { DISSEMINATION_PAGE_COPY } from './disseminationPageCopy';
import { LIVE_FEED_COPY } from './liveFeedCopy';
import { LIVE_MAP_PAGE_COPY } from './liveMapPageCopy';
import { STATION_HEALTH_PAGE_COPY } from './stationHealthPageCopy';
import { WIS2_SETUP_COPY } from './wis2SetupCopy';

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
  ...DISSEMINATION_PAGE_COPY,
  ...WIS2_SETUP_COPY,
];
