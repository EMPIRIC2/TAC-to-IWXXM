/**
 * First-party usage analytics and error reports.
 *
 * Nothing is queued or sent unless the stored consent allows it, and the
 * server checks consent again. An event carries a fixed name, the page path,
 * and optional product, duration, screen size and browser family: never
 * report text, station identifiers, names, or email.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17]
 */

import { APP_ROUTES } from './appRoutes';
import { getClientId, readConsent } from './consent';
import {
  postErrorReport,
  postUsageEvents,
  type ErrorReportPayload,
  type UsageEventPayload,
} from './privacyApi';

/** Event names the server accepts. */
export const USAGE_EVENT_NAMES = [
  'page_view',
  'nav_click',
  'convert_started',
  'convert_finished',
  'convert_failed',
  'validate_finished',
  'download',
  'preference_saved',
  'consent_changed',
  'help_opened',
  'catalog_search',
  'code_search',
] as const;

/**
 * Usage event name.
 * @example
 * const _ = true;
 */
export type UsageEventName = (typeof USAGE_EVENT_NAMES)[number];

/** Products an event may name. */
const PRODUCTS = new Set([
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
]);

/** Most events sent in one request. */
export const MAX_BATCH = 50;
/** Wait before a batch goes, in ms. */
export const FLUSH_DELAY_MS = 2000;
/** Most error reports sent in one minute. */
export const MAX_ERRORS_PER_MINUTE = 5;

let queue: UsageEventPayload[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let errorTimes: number[] = [];

/**
 * Browser family and major version from the user agent, such as "Chrome 131".
 *
 * @param userAgent - User agent string
 * @returns Family and major version, or null when unknown
 * @example
 * const _ = true;
 */
export function browserLabel(userAgent: string): string | null {
  const patterns: [string, RegExp][] = [
    ['Edge', /Edg\/(\d+)/],
    ['Firefox', /Firefox\/(\d+)/],
    ['Chrome', /Chrome\/(\d+)/],
    ['Safari', /Version\/(\d+)[^ ]* Safari/],
  ];
  for (const [family, pattern] of patterns) {
    const match = pattern.exec(userAgent);
    if (match) {
      return `${family} ${match[1]!.slice(0, 4)}`;
    }
  }
  return null;
}

/**
 * The app route of a path, without query string or fragment. A path that is
 * not an app route (a deep link with a name in it, say) becomes `/other`.
 *
 * @param path - Path to clean
 * @returns An app route path, or `/other`
 * @example
 * const _ = true;
 */
export function safePagePath(path: string): string {
  const bare = path.split(/[?#]/)[0]!;
  const trimmed = bare.length > 1 ? bare.replace(/\/+$/, '') : bare;
  return APP_ROUTES.some((route) => route.path === trimmed) ? trimmed : '/other';
}

/** Error names the server keeps; any other name is sent as `Error`. */
export const ERROR_KINDS = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'ReferenceError',
  'EvalError',
  'URIError',
  'AggregateError',
  'AbortError',
  'NetworkError',
  'ChunkLoadError',
  'SecurityError',
  'NotAllowedError',
  'QuotaExceededError',
  'DOMException',
  'UnhandledRejection',
]);

/** Control, zero-width and bidi characters. */
const CONTROL_CHARS =
  // eslint-disable-next-line no-control-regex -- the point is to remove them
  /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Three or more report-like tokens in a row, such as `METAR TTPP 021200Z`. */
const TAC_RUN = /\b[A-Z0-9/]{2,}(?:[ \t,]+[A-Z0-9/]{2,}){2,}=?/g;
const URL_QUERY = /(https?:\/\/[^\s?#)'"]+)[?#][^\s)'"]*/g;

/**
 * Remove email addresses, report text and URL query strings from error text.
 *
 * @param text - Error message or stack
 * @returns Text safe to send
 * @example
 * const _ = true;
 */
export function scrubErrorText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(CONTROL_CHARS, '')
    .replace(EMAIL, '[email]')
    .replace(URL_QUERY, '$1')
    .replace(TAC_RUN, '[report text removed]');
}

/**
 * Whether usage analytics is allowed now.
 * @example
 * const _ = true;
 */
export function analyticsAllowed(): boolean {
  return readConsent()?.analytics === true;
}

/**
 * Whether error reports are allowed now.
 * @example
 * const _ = true;
 */
export function errorReportsAllowed(): boolean {
  return readConsent()?.errorReports === true;
}

/**
 * Send the queued events now.
 *
 * @param keepalive - Let the request finish while the page closes
 * @returns Promise that settles when the request ends
 * @example
 * const _ = true;
 */
export async function flushUsage(keepalive = false): Promise<void> {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const batch = queue.slice(0, MAX_BATCH);
  queue = queue.slice(MAX_BATCH);
  if (batch.length === 0 || !analyticsAllowed()) {
    queue = [];
    return;
  }
  try {
    await postUsageEvents(getClientId(), batch, keepalive);
  } catch {
    // Analytics never gets in the way: a failed batch is dropped.
  }
}

/**
 * Record one usage event when analytics is allowed.
 *
 * @param name - Event name from {@link USAGE_EVENT_NAMES}
 * @param page - App path, such as `/rule-catalogs`
 * @param extra - Optional product and duration
 * @returns Whether the event was queued
 * @example
 * const _ = true;
 */
export function trackUsage(
  name: UsageEventName,
  page: string,
  extra: { product?: string; durationMs?: number } = {},
): boolean {
  if (!analyticsAllowed()) {
    return false;
  }
  const product = extra.product?.toUpperCase();
  queue.push({
    name,
    page: safePagePath(page),
    occurred_at: new Date().toISOString(),
    product: product && PRODUCTS.has(product) ? product : null,
    duration_ms:
      typeof extra.durationMs === 'number'
        ? Math.max(0, Math.min(3_600_000, Math.round(extra.durationMs)))
        : null,
    viewport_w: Math.min(10000, window.innerWidth),
    viewport_h: Math.min(10000, window.innerHeight),
    browser: browserLabel(navigator.userAgent),
  });
  if (queue.length >= MAX_BATCH) {
    void flushUsage();
  } else if (flushTimer === null) {
    flushTimer = setTimeout(() => void flushUsage(), FLUSH_DELAY_MS);
  }
  return true;
}

/**
 * Drop queued events (consent withdrawn, data deleted).
 * @example
 * const _ = true;
 */
export function clearUsageQueue(): void {
  queue = [];
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

/**
 * Number of queued events (tests and the Privacy page).
 * @example
 * const _ = true;
 */
export function queuedUsageCount(): number {
  return queue.length;
}

/**
 * Send one error report when error reports are allowed, at most
 * {@link MAX_ERRORS_PER_MINUTE} a minute.
 *
 * @param error - What went wrong
 * @param page - App path where it happened
 * @returns Whether the report was sent
 * @example
 * const _ = true;
 */
export async function reportError(
  error: { kind: string; message: string; stack?: string | null },
  page: string,
): Promise<boolean> {
  if (!errorReportsAllowed()) {
    return false;
  }
  const now = Date.now();
  errorTimes = errorTimes.filter((time) => now - time < 60_000);
  if (errorTimes.length >= MAX_ERRORS_PER_MINUTE) {
    return false;
  }
  errorTimes.push(now);
  const payload: ErrorReportPayload = {
    kind: ERROR_KINDS.has(error.kind) ? error.kind : 'Error',
    message: scrubErrorText(error.message).slice(0, 500) || 'Unknown error',
    page: safePagePath(page),
    occurred_at: new Date(now).toISOString(),
    browser: browserLabel(navigator.userAgent),
    stack: error.stack ? scrubErrorText(error.stack).slice(0, 4000) : null,
  };
  try {
    await postErrorReport(getClientId(), payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Turn a thrown value into the parts of an error report.
 *
 * @param value - Error or other thrown value
 * @returns Kind, message and stack
 * @example
 * const _ = true;
 */
export function errorParts(value: unknown): {
  kind: string;
  message: string;
  stack: string | null;
} {
  if (value instanceof Error) {
    return { kind: value.name, message: value.message, stack: value.stack ?? null };
  }
  return { kind: 'Error', message: String(value), stack: null };
}

/**
 * Listen for uncaught errors and rejected promises and report them.
 *
 * @returns Function that stops listening
 * @example
 * const _ = true;
 */
export function installErrorReporting(): () => void {
  const onError = (event: ErrorEvent) => {
    void reportError(
      errorParts(event.error ?? event.message),
      window.location.pathname,
    );
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    void reportError(errorParts(event.reason), window.location.pathname);
  };
  const onHide = () => void flushUsage(true);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  window.addEventListener('pagehide', onHide);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    window.removeEventListener('pagehide', onHide);
  };
}

/**
 * Reset module state (tests).
 * @example
 * const _ = true;
 */
export function resetUsageAnalyticsForTests(): void {
  clearUsageQueue();
  errorTimes = [];
}
