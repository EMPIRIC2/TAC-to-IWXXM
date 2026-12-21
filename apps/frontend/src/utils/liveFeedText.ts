/**
 * Pure sentence builders of the Live feed: row result, note, delay, live
 * status, verdict, tab labels and the freshness footer. Wording follows the
 * design; the words come from `liveFeedCopy.ts`.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: doc-standards]
 */

import type {
  LiveFeedDelayBasis,
  LiveFeedItem,
  LiveFeedResponse,
  LiveFeedResultFilter,
} from './liveFeedApi';
import * as C from './liveFeedCopy';
import { formatUtcClock, isoClock } from './liveFeedRows';

/**
 * Put values into a copy template such as `'{n} reports'`.
 *
 * @param template - Copy with `{name}` slots
 * @param values - Values by slot name
 * @returns Filled text
 * @example
 * const _ = true;
 */
export function fillCopy(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) =>
    name in values ? String(values[name]) : slot,
  );
}

/**
 * Pick the one or many form of a count.
 *
 * @param n - Count
 * @param one - Text for 1
 * @param many - Template for other counts
 * @returns Text
 * @example
 * const _ = true;
 */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : fillCopy(many, { n });
}

/**
 * Look of a row result: text, mark and colour class.
 * @example
 * const _ = true;
 */
export interface FeedResultLook {
  /** Result text. */
  text: string;
  /** Shape before the text. */
  mark: string;
  /** Text colour class. */
  fg: string;
  /** Left edge colour (CSS value from tokens). */
  edge: string;
}

/**
 * Warning count of a report, falling back to the issue count.
 *
 * @param item - Report
 * @returns Count
 * @example
 * const _ = true;
 */
function warningCount(item: LiveFeedItem): number {
  return item.warning_count || item.issues.length;
}

/**
 * Result text, mark, colour and edge of a row.
 *
 * @param item - Report
 * @returns Look of the result
 * @example
 * const _ = true;
 */
export function feedResultLook(item: LiveFeedItem): FeedResultLook {
  if (item.result === 'err') {
    return {
      text: C.LIVE_FEED_RESULT_ERR,
      mark: '✕',
      fg: 'bp-fg-bad',
      edge: 'var(--error-solid)',
    };
  }
  if (item.result === 'warn') {
    return {
      text: plural(
        warningCount(item),
        C.LIVE_FEED_RESULT_WARN_ONE,
        C.LIVE_FEED_RESULT_WARN_MANY,
      ),
      mark: '▲',
      fg: 'bp-fg-warn',
      edge: 'var(--warning-solid)',
    };
  }
  return {
    text: C.LIVE_FEED_RESULT_OK,
    mark: '✓',
    fg: 'bp-fg-ok',
    edge: 'transparent',
  };
}

/**
 * Issue text without the final full stop.
 *
 * @param issue - Issue sentence
 * @returns Trimmed text
 * @example
 * const _ = true;
 */
function bare(issue: string): string {
  return issue.trim().replace(/\.+$/, '');
}

/**
 * Lower-case the first letter of a sentence that goes after a colon, but
 * keep codes such as `RMK` as they are.
 *
 * @param text - Sentence
 * @returns Text
 * @example
 * const _ = true;
 */
function lowerFirst(text: string): string {
  const second = text.charAt(1);
  if (second && second === second.toUpperCase()) {
    return text;
  }
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Late end of the note, when the report came outside its on-time window.
 *
 * @param item - Report
 * @returns Sentence or an empty string
 * @example
 * const _ = true;
 */
function lateNote(item: LiveFeedItem): string {
  return item.late === true ? ` ${C.LIVE_FEED_NOTE_LATE}` : '';
}

/**
 * Note start for a report with warnings.
 *
 * @param item - Report
 * @returns Sentence
 * @example
 * const _ = true;
 */
function warnNote(item: LiveFeedItem): string {
  const count = plural(
    warningCount(item),
    C.LIVE_FEED_RESULT_WARN_ONE,
    C.LIVE_FEED_RESULT_WARN_MANY,
  );
  const issues = item.issues.map(bare).filter(Boolean);
  if (issues.length === 0) {
    return `${C.LIVE_FEED_NOTE_WARN} ${count}.`;
  }
  return `${C.LIVE_FEED_NOTE_WARN} ${count}: ${issues.map(lowerFirst).join('; ')}.`;
}

/**
 * Note start for a report that was not converted.
 *
 * @param item - Report
 * @returns Sentence
 * @example
 * const _ = true;
 */
function errNote(item: LiveFeedItem): string {
  const issues = item.issues.map(bare).filter(Boolean);
  return [C.LIVE_FEED_NOTE_ERR, ...issues.map((issue) => `${issue}.`)].join(' ');
}

/**
 * Note sentence of an open row, built from the result and the issues.
 *
 * @param item - Report
 * @returns Note
 * @example
 * const _ = true;
 */
export function feedNote(item: LiveFeedItem): string {
  if (item.result === 'err') {
    return errNote(item) + lateNote(item);
  }
  if (item.result === 'warn') {
    return warnNote(item) + lateNote(item);
  }
  return C.LIVE_FEED_NOTE_OK + lateNote(item);
}

/**
 * Minutes to show for a delay. A late report never shows a rounded value
 * inside its window: where whole minutes would land inside it, one decimal
 * rounded away from the window is shown (6.1 minutes, not 6).
 *
 * @param delay - Minutes from the basis time; negative is before
 * @param late - Whether the report is late
 * @param basis - What the delay is measured from
 * @returns Minutes, whole or with one decimal
 * @example
 * const _ = true;
 */
export function delayAmount(
  delay: number,
  late: boolean,
  basis: LiveFeedDelayBasis,
): number {
  const abs = Math.abs(delay);
  const whole = Math.round(abs);
  if (!late || !insideWindow(delay < 0 ? -whole : whole, basis)) {
    return whole;
  }
  // Round the tenths away from the window: down near its near edge (30 min
  // before validity), up everywhere else.
  const down = basis === 'validity' && abs < 45;
  return (down ? Math.floor(abs * 10) : Math.ceil(abs * 10)) / 10;
}

/**
 * Whether a whole-minute delay lies inside the on-time window.
 *
 * @param minutes - Signed whole minutes
 * @param basis - What the delay is measured from
 * @returns True inside the window
 * @example
 * const _ = true;
 */
function insideWindow(minutes: number, basis: LiveFeedDelayBasis): boolean {
  return basis === 'validity'
    ? minutes <= -30 && minutes >= -60
    : minutes >= 0 && minutes <= 6;
}

/**
 * Delay sentence of an open row.
 *
 * @param item - Report
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function feedDelay(item: LiveFeedItem): string {
  if (item.received_at === null || item.delay_minutes === null) {
    return C.LIVE_FEED_DELAY_UNKNOWN;
  }
  if (item.delay_basis === null) {
    return C.LIVE_FEED_DELAY_NONE;
  }
  const n = delayAmount(item.delay_minutes, item.late === true, item.delay_basis);
  const minutes = plural(n, C.LIVE_FEED_MINUTE_ONE, C.LIVE_FEED_MINUTE_MANY);
  const before = item.delay_minutes < 0;
  const template =
    item.delay_basis === 'validity'
      ? before
        ? C.LIVE_FEED_DELAY_VALIDITY_BEFORE
        : C.LIVE_FEED_DELAY_VALIDITY_AFTER
      : before
        ? C.LIVE_FEED_DELAY_OBS_BEFORE
        : C.LIVE_FEED_DELAY_OBS;
  const windowText =
    item.delay_basis === 'validity'
      ? C.LIVE_FEED_WINDOW_VALIDITY
      : C.LIVE_FEED_WINDOW_OBS;
  return fillCopy(template, { minutes, window: windowText });
}

/**
 * Text of the live status.
 *
 * @param paused - Whether the list is paused
 * @param waiting - New reports waiting while paused
 * @param fetchedAt - Time of the last answer on screen
 * @param failed - Whether the last request failed
 * @returns Status text
 * @example
 * const _ = true;
 */
export function feedLiveText(
  paused: boolean,
  waiting: number,
  fetchedAt: Date | null,
  failed = false,
): string {
  if (failed) {
    return C.LIVE_FEED_NOT_UPDATING;
  }
  if (paused) {
    if (waiting === 0) {
      return C.LIVE_FEED_PAUSED_NONE;
    }
    return waiting === 1
      ? C.LIVE_FEED_PAUSED_ONE
      : fillCopy(C.LIVE_FEED_PAUSED_MANY, { n: waiting });
  }
  return fetchedAt
    ? fillCopy(C.LIVE_FEED_LIVE_UPDATED, { time: formatUtcClock(fetchedAt, true) })
    : C.LIVE_FEED_LIVE;
}

/**
 * What the verdict panel says.
 * @example
 * const _ = true;
 */
export interface FeedVerdictText {
  /** Colour role. */
  tone: 'ok' | 'bad' | 'warn' | 'neutral';
  /** Big line. */
  head: string;
  /** Line under it. */
  sub: string;
  /** Show the "Show errors" button. */
  showErrors: boolean;
}

/**
 * Whole minutes of a number of seconds.
 *
 * @param seconds - Seconds, or null
 * @returns Minutes, at least 0
 * @example
 * const _ = true;
 */
function minutesOf(seconds: number | null): number {
  return Math.max(0, Math.floor((seconds ?? 0) / 60));
}

/**
 * Verdict built from the last-hour totals; "at least" when the snapshot
 * hit its row cap.
 *
 * @param data - Feed answer with a snapshot that is fresh
 * @returns Verdict
 * @example
 * const _ = true;
 */
function totalsVerdict(data: LiveFeedResponse): FeedVerdictText {
  const hour = data.last_hour;
  const reports = plural(hour.reports, C.LIVE_FEED_REPORT_ONE, C.LIVE_FEED_REPORT_MANY);
  const lead = fillCopy(C.LIVE_FEED_LAST_HOUR, {
    reports: hour.capped ? fillCopy(C.LIVE_FEED_AT_LEAST, { reports }) : reports,
    stations: plural(hour.stations, C.LIVE_FEED_STATION_ONE, C.LIVE_FEED_STATION_MANY),
  });
  const parts = [fillCopy(C.LIVE_FEED_RECEIVED_LATE, { n: hour.late })];
  if (hour.warnings > 0) {
    parts.push(fillCopy(C.LIVE_FEED_WITH_WARNINGS, { n: hour.warnings }));
  }
  const sub = parts.join(' · ');
  if (hour.errors > 0) {
    const errors = plural(hour.errors, C.LIVE_FEED_ERROR_ONE, C.LIVE_FEED_ERROR_MANY);
    return { tone: 'bad', head: `${lead} ${errors}`, sub, showErrors: true };
  }
  return {
    tone: 'ok',
    head: `${lead} ${C.LIVE_FEED_NO_ERRORS}`,
    sub,
    showErrors: false,
  };
}

/**
 * Verdict of the feed: no evaluation yet, an old snapshot, or the
 * last-hour totals.
 *
 * @param data - Feed answer
 * @returns Verdict
 * @example
 * const _ = true;
 */
export function feedVerdict(data: LiveFeedResponse): FeedVerdictText {
  if (data.computed_at === null) {
    return {
      tone: 'neutral',
      head: C.LIVE_FEED_NEVER,
      sub: fillCopy(C.LIVE_FEED_NEVER_SUB, { n: minutesOf(data.interval_seconds) }),
      showErrors: false,
    };
  }
  if (data.stale) {
    return {
      tone: 'warn',
      head: fillCopy(C.LIVE_FEED_STALE, { n: minutesOf(data.age_seconds) }),
      sub: fillCopy(C.LIVE_FEED_STALE_SUB, { time: isoClock(data.computed_at) }),
      showErrors: false,
    };
  }
  return totalsVerdict(data);
}

/**
 * One result tab.
 * @example
 * const _ = true;
 */
export interface FeedTab {
  /** Filter value. */
  value: LiveFeedResultFilter;
  /** Button text. */
  label: string;
}

/**
 * Result tabs with their counts.
 *
 * @param data - Feed answer, or null before the first answer
 * @returns Tabs
 * @example
 * const _ = true;
 */
export function feedTabs(data: LiveFeedResponse | null): FeedTab[] {
  const counts = data?.counts ?? { all: 0, err: 0, warn: 0, late: 0 };
  return [
    { value: '', label: C.LIVE_FEED_TAB_ALL },
    { value: 'err', label: fillCopy(C.LIVE_FEED_TAB_ERRORS, { n: counts.err }) },
    { value: 'warn', label: fillCopy(C.LIVE_FEED_TAB_WARNINGS, { n: counts.warn }) },
    { value: 'late', label: fillCopy(C.LIVE_FEED_TAB_LATE, { n: counts.late }) },
  ];
}

/**
 * Age part of the footer.
 *
 * @param seconds - Snapshot age in seconds, or null
 * @returns Age text, or an empty string when unknown
 * @example
 * const _ = true;
 */
function ageText(seconds: number | null): string {
  if (seconds === null) {
    return '';
  }
  const minutes = minutesOf(seconds);
  return minutes < 1
    ? C.LIVE_FEED_FOOT_AGE_NEW
    : fillCopy(C.LIVE_FEED_FOOT_AGE, { n: minutes });
}

/**
 * Retention part of the footer.
 *
 * @param hours - Hours kept
 * @returns Text, or the design's to-do marker when not known
 * @example
 * const _ = true;
 */
function keepsText(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return C.LIVE_FEED_FOOT_KEEPS_UNKNOWN;
  }
  return plural(hours, C.LIVE_FEED_FOOT_KEEPS_ONE, C.LIVE_FEED_FOOT_KEEPS);
}

/**
 * Freshness footer under the list.
 *
 * @param data - Feed answer
 * @returns Footer text
 * @example
 * const _ = true;
 */
export function feedFooter(data: LiveFeedResponse): string {
  let source: string = C.LIVE_FEED_FOOT_NEVER;
  if (data.computed_at !== null) {
    source = fillCopy(C.LIVE_FEED_FOOT_SNAPSHOT, {
      interval: minutesOf(data.interval_seconds),
      time: isoClock(data.computed_at),
    });
    const age = ageText(data.age_seconds);
    source = age ? `${source}, ${age}` : source;
  }
  const line = [source, C.LIVE_FEED_FOOT_ROWS, keepsText(data.retention_hours)].join(
    ' · ',
  );
  return `${line}. ${C.LIVE_FEED_FOOT_LATE_MEANS}`;
}
