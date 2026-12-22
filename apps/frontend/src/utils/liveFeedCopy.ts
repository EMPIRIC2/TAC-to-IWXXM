/**
 * Operator-visible copy of the Live feed page. Words in braces, such as
 * `{n}`, are filled in by `utils/liveFeedText.ts`.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: doc-standards]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Page title. */
export const LIVE_FEED_TITLE = 'Live feed';
/** Line under the title. */
export const LIVE_FEED_SUB = 'Reports as they arrive, newest first. Times in UTC.';

/** Live status before the first answer. */
export const LIVE_FEED_LIVE = 'Live';
/** Live status after an answer. */
export const LIVE_FEED_LIVE_UPDATED = 'Live · updated {time}';
/** Paused status with one new report. */
export const LIVE_FEED_PAUSED_ONE = 'Paused · 1 new report waiting';
/** Paused status with new reports. */
export const LIVE_FEED_PAUSED_MANY = 'Paused · {n} new reports waiting';
/** Paused status with no new reports. */
export const LIVE_FEED_PAUSED_NONE = 'Paused · no new reports yet';
/** Live status while the last poll failed. */
export const LIVE_FEED_NOT_UPDATING = 'Not updating';
/** Button that stops the list from changing. */
export const LIVE_FEED_PAUSE = 'Pause';
/** Button that starts the list again. */
export const LIVE_FEED_RESUME = 'Resume';

/** Verdict: totals of the last hour. */
export const LIVE_FEED_LAST_HOUR = 'Last hour: {reports} from {stations}.';
/** Verdict: report count when the snapshot hit its cap; `{reports}` is the count. */
export const LIVE_FEED_AT_LEAST = 'at least {reports}';
/** Verdict: no errors. */
export const LIVE_FEED_NO_ERRORS = 'No errors';
/** One report. */
export const LIVE_FEED_REPORT_ONE = '1 report';
/** Reports. */
export const LIVE_FEED_REPORT_MANY = '{n} reports';
/** One station. */
export const LIVE_FEED_STATION_ONE = '1 station';
/** Stations. */
export const LIVE_FEED_STATION_MANY = '{n} stations';
/** One error. */
export const LIVE_FEED_ERROR_ONE = '1 error';
/** Errors. */
export const LIVE_FEED_ERROR_MANY = '{n} errors';
/** Verdict sub: late reports. */
export const LIVE_FEED_RECEIVED_LATE = '{n} received late';
/** Verdict sub: reports with warnings. */
export const LIVE_FEED_WITH_WARNINGS = '{n} with warnings';
/** Button that opens the Errors tab. */
export const LIVE_FEED_SHOW_ERRORS = 'Show errors';
/** Verdict when the snapshot is old. */
export const LIVE_FEED_STALE = 'The feed has not updated for {n} min';
/** Verdict sub when the snapshot is old. */
export const LIVE_FEED_STALE_SUB =
  'Last snapshot {time} UTC. The reports below can be out of date.';
/** Verdict when no evaluation ran. */
export const LIVE_FEED_NEVER = 'No evaluation has run yet';
/** Verdict sub when no evaluation ran. */
export const LIVE_FEED_NEVER_SUB =
  'Reports show here after the first {n}-minute evaluation.';

/** Accessible name of the reports panel. */
export const LIVE_FEED_REPORTS = 'Reports';
/** Accessible name of the search box. */
export const LIVE_FEED_SEARCH_LABEL = 'Search stations';
/** Placeholder of the search box. */
export const LIVE_FEED_SEARCH_PLACEHOLDER = 'Station or type';
/** Text of the button that clears the report type filter. */
export const LIVE_FEED_PRODUCT_FILTER = 'Type: {product}';
/** Accessible name of the button that clears the report type filter. */
export const LIVE_FEED_PRODUCT_CLEAR = 'Clear the report type filter {product}';
/** Accessible name of the result tabs. */
export const LIVE_FEED_TABS_LABEL = 'Show';
/** Tab: all reports. */
export const LIVE_FEED_TAB_ALL = 'All';
/** Tab: errors. */
export const LIVE_FEED_TAB_ERRORS = 'Errors ({n})';
/** Tab: warnings. */
export const LIVE_FEED_TAB_WARNINGS = 'Warnings ({n})';
/** Tab: late reports. */
export const LIVE_FEED_TAB_LATE = 'Late ({n})';
/** Count of shown reports. */
export const LIVE_FEED_SHOWING = 'Showing {shown} of {total}';

/** Row result: converted. */
export const LIVE_FEED_RESULT_OK = 'Converted';
/** Row result: one warning. */
export const LIVE_FEED_RESULT_WARN_ONE = '1 warning';
/** Row result: warnings. */
export const LIVE_FEED_RESULT_WARN_MANY = '{n} warnings';
/** Row result: not converted. */
export const LIVE_FEED_RESULT_ERR = 'Error';
/** Tag on a late row. */
export const LIVE_FEED_LATE = 'Late';

/** Note: converted with no notes. */
export const LIVE_FEED_NOTE_OK = 'Converted with no notes.';
/** Note start: converted with warnings. */
export const LIVE_FEED_NOTE_WARN = 'Converted.';
/** Note start: not converted. */
export const LIVE_FEED_NOTE_ERR = 'Not converted.';
/** Note end for a late report. */
export const LIVE_FEED_NOTE_LATE = 'Received outside the on-time window.';

/** One minute. */
export const LIVE_FEED_MINUTE_ONE = '1 minute';
/** Minutes. */
export const LIVE_FEED_MINUTE_MANY = '{n} minutes';
/** On-time window of METAR and SPECI (Station health profile). */
export const LIVE_FEED_WINDOW_OBS = 'window: up to 6 minutes after';
/** On-time window of TAF (Station health profile). */
export const LIVE_FEED_WINDOW_VALIDITY = 'window: 30 to 60 minutes before';
/** Delay after the observation time. */
export const LIVE_FEED_DELAY_OBS =
  'Received {minutes} after observation time ({window})';
/** Delay before the observation time. */
export const LIVE_FEED_DELAY_OBS_BEFORE =
  'Received {minutes} before observation time ({window})';
/** Delay before validity. */
export const LIVE_FEED_DELAY_VALIDITY_BEFORE =
  'Received {minutes} before validity starts ({window})';
/** Delay after validity started. */
export const LIVE_FEED_DELAY_VALIDITY_AFTER =
  'Received {minutes} after validity starts ({window})';
/** Received time not known. */
export const LIVE_FEED_DELAY_UNKNOWN =
  'The received time is not known, so the timing cannot be checked.';
/** No timing window for this type. */
export const LIVE_FEED_DELAY_NONE = 'No timing window applies to this report type.';

/** Button: open the report in Results. */
export const LIVE_FEED_OPEN_RESULTS = 'Open in Results';
/** Button: open Station health. */
export const LIVE_FEED_STATION_HEALTH = 'Station health';
/** Button: copy the report text. */
export const LIVE_FEED_COPY_TAC = 'Copy TAC';
/** Copy worked. */
export const LIVE_FEED_COPY_OK = 'Report text copied.';
/** Copy failed. */
export const LIVE_FEED_COPY_FAILED =
  'Could not copy. Select the report text and copy it by hand.';

/** Button that shows older reports. */
export const LIVE_FEED_SHOW_OLDER = 'Show {n} older';
/** No rows for the filters. */
export const LIVE_FEED_EMPTY = 'No reports match these filters.';
/** The API refused the filters; `{detail}` is its reason. */
export const LIVE_FEED_INVALID = 'These filters are not valid: {detail}';
/** Button that clears the search, type and result tab. */
export const LIVE_FEED_CLEAR_FILTERS = 'Clear filters';
/** Hint when the search had characters the feed cannot search for. */
export const LIVE_FEED_SEARCH_HINT = 'Search uses letters, digits and spaces only.';
/** Time column text for screen readers when a report has no time. */
export const LIVE_FEED_TIME_UNKNOWN = 'time unknown';

/** Footer: source and snapshot. */
export const LIVE_FEED_FOOT_SNAPSHOT =
  'Updated from the {interval}-minute evaluation. Snapshot {time} UTC';
/** Footer: age of the snapshot. */
export const LIVE_FEED_FOOT_AGE = '{n} min old';
/** Footer: snapshot under a minute old. */
export const LIVE_FEED_FOOT_AGE_NEW = 'less than 1 min old';
/** Footer: no snapshot. */
export const LIVE_FEED_FOOT_NEVER = 'No evaluation has run yet';
/** Footer: how to read a row. */
export const LIVE_FEED_FOOT_ROWS = 'open a row for the report text and timing';
/** Footer: one hour kept. */
export const LIVE_FEED_FOOT_KEEPS_ONE = 'keeps the last 1 hour';
/** Footer: hours kept. */
export const LIVE_FEED_FOOT_KEEPS = 'keeps the last {n} hours';
/** Footer: retention not known (owner to-do marker from the design). */
export const LIVE_FEED_FOOT_KEEPS_UNKNOWN =
  '[confirm how far back the feed keeps reports]';
/** Footer: what late means with live data. */
export const LIVE_FEED_FOOT_LATE_MEANS =
  'Late means this app received the report after the window; times come from the Aviation Weather Center pull.';

/**
 * Catalog entries for the operator copy guard.
 * @example
 * const _ = true;
 */
export const LIVE_FEED_COPY: OperatorVisibleCopyEntry[] = [
  { id: 'feed.title', text: LIVE_FEED_TITLE },
  { id: 'feed.sub', text: LIVE_FEED_SUB },
  { id: 'feed.live', text: LIVE_FEED_LIVE },
  { id: 'feed.live-updated', text: LIVE_FEED_LIVE_UPDATED },
  { id: 'feed.paused-one', text: LIVE_FEED_PAUSED_ONE },
  { id: 'feed.paused-many', text: LIVE_FEED_PAUSED_MANY },
  { id: 'feed.paused-none', text: LIVE_FEED_PAUSED_NONE },
  { id: 'feed.not-updating', text: LIVE_FEED_NOT_UPDATING },
  { id: 'feed.pause', text: LIVE_FEED_PAUSE },
  { id: 'feed.resume', text: LIVE_FEED_RESUME },
  { id: 'feed.last-hour', text: LIVE_FEED_LAST_HOUR },
  { id: 'feed.at-least', text: LIVE_FEED_AT_LEAST },
  { id: 'feed.no-errors', text: LIVE_FEED_NO_ERRORS },
  { id: 'feed.report-one', text: LIVE_FEED_REPORT_ONE },
  { id: 'feed.report-many', text: LIVE_FEED_REPORT_MANY },
  { id: 'feed.station-one', text: LIVE_FEED_STATION_ONE },
  { id: 'feed.station-many', text: LIVE_FEED_STATION_MANY },
  { id: 'feed.error-one', text: LIVE_FEED_ERROR_ONE },
  { id: 'feed.error-many', text: LIVE_FEED_ERROR_MANY },
  { id: 'feed.received-late', text: LIVE_FEED_RECEIVED_LATE },
  { id: 'feed.with-warnings', text: LIVE_FEED_WITH_WARNINGS },
  { id: 'feed.show-errors', text: LIVE_FEED_SHOW_ERRORS },
  { id: 'feed.stale', text: LIVE_FEED_STALE },
  { id: 'feed.stale-sub', text: LIVE_FEED_STALE_SUB },
  { id: 'feed.never', text: LIVE_FEED_NEVER },
  { id: 'feed.never-sub', text: LIVE_FEED_NEVER_SUB },
  { id: 'feed.reports', text: LIVE_FEED_REPORTS },
  { id: 'feed.search-label', text: LIVE_FEED_SEARCH_LABEL },
  { id: 'feed.search-placeholder', text: LIVE_FEED_SEARCH_PLACEHOLDER },
  { id: 'feed.product-filter', text: LIVE_FEED_PRODUCT_FILTER },
  { id: 'feed.product-clear', text: LIVE_FEED_PRODUCT_CLEAR },
  { id: 'feed.tabs-label', text: LIVE_FEED_TABS_LABEL },
  { id: 'feed.tab-all', text: LIVE_FEED_TAB_ALL },
  { id: 'feed.tab-errors', text: LIVE_FEED_TAB_ERRORS },
  { id: 'feed.tab-warnings', text: LIVE_FEED_TAB_WARNINGS },
  { id: 'feed.tab-late', text: LIVE_FEED_TAB_LATE },
  { id: 'feed.showing', text: LIVE_FEED_SHOWING },
  { id: 'feed.result-ok', text: LIVE_FEED_RESULT_OK },
  { id: 'feed.result-warn-one', text: LIVE_FEED_RESULT_WARN_ONE },
  { id: 'feed.result-warn-many', text: LIVE_FEED_RESULT_WARN_MANY },
  { id: 'feed.result-err', text: LIVE_FEED_RESULT_ERR },
  { id: 'feed.late', text: LIVE_FEED_LATE },
  { id: 'feed.note-ok', text: LIVE_FEED_NOTE_OK },
  { id: 'feed.note-warn', text: LIVE_FEED_NOTE_WARN },
  { id: 'feed.note-err', text: LIVE_FEED_NOTE_ERR },
  { id: 'feed.note-late', text: LIVE_FEED_NOTE_LATE },
  { id: 'feed.window-obs', text: LIVE_FEED_WINDOW_OBS },
  { id: 'feed.window-validity', text: LIVE_FEED_WINDOW_VALIDITY },
  { id: 'feed.minute-one', text: LIVE_FEED_MINUTE_ONE },
  { id: 'feed.minute-many', text: LIVE_FEED_MINUTE_MANY },
  { id: 'feed.delay-obs', text: LIVE_FEED_DELAY_OBS },
  { id: 'feed.delay-obs-before', text: LIVE_FEED_DELAY_OBS_BEFORE },
  { id: 'feed.delay-validity-before', text: LIVE_FEED_DELAY_VALIDITY_BEFORE },
  { id: 'feed.delay-validity-after', text: LIVE_FEED_DELAY_VALIDITY_AFTER },
  { id: 'feed.delay-unknown', text: LIVE_FEED_DELAY_UNKNOWN },
  { id: 'feed.delay-none', text: LIVE_FEED_DELAY_NONE },
  { id: 'feed.open-results', text: LIVE_FEED_OPEN_RESULTS },
  { id: 'feed.station-health', text: LIVE_FEED_STATION_HEALTH },
  { id: 'feed.copy-tac', text: LIVE_FEED_COPY_TAC },
  { id: 'feed.copy-ok', text: LIVE_FEED_COPY_OK },
  { id: 'feed.copy-failed', text: LIVE_FEED_COPY_FAILED },
  { id: 'feed.show-older', text: LIVE_FEED_SHOW_OLDER },
  { id: 'feed.empty', text: LIVE_FEED_EMPTY },
  { id: 'feed.invalid', text: LIVE_FEED_INVALID },
  { id: 'feed.clear-filters', text: LIVE_FEED_CLEAR_FILTERS },
  { id: 'feed.search-hint', text: LIVE_FEED_SEARCH_HINT },
  { id: 'feed.time-unknown', text: LIVE_FEED_TIME_UNKNOWN },
  { id: 'feed.foot-snapshot', text: LIVE_FEED_FOOT_SNAPSHOT },
  { id: 'feed.foot-age', text: LIVE_FEED_FOOT_AGE },
  { id: 'feed.foot-age-new', text: LIVE_FEED_FOOT_AGE_NEW },
  { id: 'feed.foot-never', text: LIVE_FEED_FOOT_NEVER },
  { id: 'feed.foot-rows', text: LIVE_FEED_FOOT_ROWS },
  { id: 'feed.foot-keeps-one', text: LIVE_FEED_FOOT_KEEPS_ONE },
  { id: 'feed.foot-keeps', text: LIVE_FEED_FOOT_KEEPS },
  { id: 'feed.foot-keeps-unknown', text: LIVE_FEED_FOOT_KEEPS_UNKNOWN },
  { id: 'feed.foot-late-means', text: LIVE_FEED_FOOT_LATE_MEANS },
];
