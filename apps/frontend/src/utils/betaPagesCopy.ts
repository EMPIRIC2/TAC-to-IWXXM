/**
 * Copy shared by the Beta pages: Live map, Live feed, Station health,
 * Dissemination and WIS2 setup.
 * [Corpus: ui-style §Beta label] [Corpus: fr FR-083]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Tag next to every Beta page title. */
export const BETA_TAG_LABEL = 'Beta';

/** Right-hand link text in the Beta notice summary. */
export const BETA_NOTICE_MORE = 'What works';

/** Heading of the list of parts that work. */
export const BETA_NOTICE_WORKS_NOW = 'Works now';

/** Heading of the list of parts that do not work yet. */
export const BETA_NOTICE_NOT_YET = 'Not yet';

/** Link to the feedback page. */
export const BETA_NOTICE_FEEDBACK = 'Send feedback';

/** Link to the Help page section on Beta. */
export const BETA_NOTICE_WHAT_BETA_MEANS = 'What Beta means';

/** Accessible name of a dialog close button. */
export const BETA_CLOSE_LABEL = 'Close';

/** Generic message when the API cannot be reached. */
export const BETA_LOAD_FAILED =
  'Could not load this data. Check your connection and try again.';

/** Button that loads the data again after an error. */
export const BETA_RETRY_LABEL = 'Try again';

/** Shown while data loads. */
export const BETA_LOADING_LABEL = 'Loading…';

/** Text after the time of the last refresh. */
export const BETA_UTC_SUFFIX = 'UTC';

/**
 * Catalog entries for the operator copy guard.
 * @example
 * const _ = true;
 */
export const BETA_PAGES_COPY: OperatorVisibleCopyEntry[] = [
  { id: 'beta.tag', text: BETA_TAG_LABEL },
  { id: 'beta.notice-more', text: BETA_NOTICE_MORE },
  { id: 'beta.notice-works-now', text: BETA_NOTICE_WORKS_NOW },
  { id: 'beta.notice-not-yet', text: BETA_NOTICE_NOT_YET },
  { id: 'beta.notice-feedback', text: BETA_NOTICE_FEEDBACK },
  { id: 'beta.notice-what-beta-means', text: BETA_NOTICE_WHAT_BETA_MEANS },
  { id: 'beta.close', text: BETA_CLOSE_LABEL },
  { id: 'beta.load-failed', text: BETA_LOAD_FAILED },
  { id: 'beta.retry', text: BETA_RETRY_LABEL },
  { id: 'beta.loading', text: BETA_LOADING_LABEL },
];
