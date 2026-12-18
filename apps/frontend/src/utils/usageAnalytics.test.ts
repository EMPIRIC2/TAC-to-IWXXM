/**
 * Usage analytics and error reports: nothing leaves without consent, no
 * free text or report text in an event, batching, rate limit.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17] [Corpus: tests TC-UIR3-ANALYTICS]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetConsent, storeConsent } from './consent';
import * as api from './privacyApi';
import {
  FLUSH_DELAY_MS,
  MAX_BATCH,
  MAX_ERRORS_PER_MINUTE,
  analyticsAllowed,
  browserLabel,
  clearUsageQueue,
  errorParts,
  errorReportsAllowed,
  flushUsage,
  installErrorReporting,
  queuedUsageCount,
  reportError,
  resetUsageAnalyticsForTests,
  safePagePath,
  scrubErrorText,
  trackUsage,
} from './usageAnalytics';

const allow = (analytics: boolean, errorReports: boolean) =>
  storeConsent({ analytics, errorReports, source: 'banner' });

describe('usage analytics', () => {
  let events: ReturnType<typeof vi.spyOn>;
  let errors: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
    resetUsageAnalyticsForTests();
    events = vi.spyOn(api, 'postUsageEvents').mockResolvedValue({ accepted: 1 });
    errors = vi.spyOn(api, 'postErrorReport').mockResolvedValue({ accepted: 1 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['Mozilla/5.0 Chrome/131.0.0 Safari/537.36 Edg/131.0', 'Edge 131'],
    ['Mozilla/5.0 Gecko/20100101 Firefox/133.0', 'Firefox 133'],
    ['Mozilla/5.0 AppleWebKit Chrome/131.0.6778 Safari/537.36', 'Chrome 131'],
    ['Mozilla/5.0 (Macintosh) Version/18.2 Safari/605.1.15', 'Safari 18'],
    ['curl/8', null],
  ])('names the browser family of %s', (ua, label) => {
    expect(browserLabel(ua)).toBe(label);
  });

  it.each([
    ['/rule-catalogs?q=KJFK#x', '/rule-catalogs'],
    ['/help/', '/help'],
    ['/', '/'],
    ['/john-doe-example-org/kjfk-metar', '/other'],
    ['/History/../ABC', '/other'],
    ['help', '/other'],
    ['/p<script>', '/other'],
  ])('maps the page path %s to an app route', (path, clean) => {
    expect(safePagePath(path)).toBe(clean);
  });

  it('scrubs email, report text and query strings from error text', () => {
    expect(
      scrubErrorText(
        'failed METAR KJFK 121151Z 18010KT for a.b@met.org at https://x.org/p?token=1',
      ),
    ).toBe('failed [report text removed] for [email] at https://x.org/p');
  });

  it('queues nothing and sends nothing without consent', async () => {
    expect(analyticsAllowed()).toBe(false);
    expect(trackUsage('page_view', '/')).toBe(false);
    await flushUsage();
    expect(events).not.toHaveBeenCalled();
    expect(await reportError({ kind: 'Error', message: 'x' }, '/')).toBe(false);
    expect(errors).not.toHaveBeenCalled();
  });

  it('sends a batch after the delay with only allowed fields', async () => {
    vi.useFakeTimers();
    allow(true, false);
    expect(
      trackUsage('convert_finished', '/?tac=METAR', {
        product: 'metar',
        durationMs: 4_000_000.4,
      }),
    ).toBe(true);
    expect(
      trackUsage('download', '/', { product: 'NOT_A_PRODUCT', durationMs: -5 }),
    ).toBe(true);
    expect(queuedUsageCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(FLUSH_DELAY_MS);
    expect(events).toHaveBeenCalledTimes(1);
    const [clientId, batch] = events.mock.calls[0] as [string, api.UsageEventPayload[]];
    expect(clientId).toMatch(/^[0-9a-f-]{36}$/);
    expect(batch[0]).toMatchObject({
      name: 'convert_finished',
      page: '/',
      product: 'METAR',
      duration_ms: 3_600_000,
    });
    expect(batch[1]).toMatchObject({ product: null, duration_ms: 0 });
    expect(Object.keys(batch[0]!).sort()).toEqual(
      [
        'browser',
        'duration_ms',
        'name',
        'occurred_at',
        'page',
        'product',
        'viewport_h',
        'viewport_w',
      ].sort(),
    );
    expect(trackUsage('help_opened', '/help')).toBe(true);
    expect(batch).toHaveLength(2);
  });

  it('sends at once when the batch is full', () => {
    allow(true, false);
    for (let index = 0; index < MAX_BATCH; index += 1) {
      trackUsage('nav_click', '/');
    }
    expect(events).toHaveBeenCalledTimes(1);
    expect((events.mock.calls[0] as unknown[])[1]).toHaveLength(MAX_BATCH);
  });

  it('drops the queue when consent is withdrawn before sending', async () => {
    allow(true, false);
    trackUsage('page_view', '/');
    allow(false, false);
    await flushUsage();
    expect(events).not.toHaveBeenCalled();
    expect(queuedUsageCount()).toBe(0);
  });

  it('swallows a failed batch', async () => {
    allow(true, false);
    events.mockRejectedValueOnce(new Error('down'));
    trackUsage('page_view', '/');
    await expect(flushUsage(true)).resolves.toBeUndefined();
    expect((events.mock.calls[0] as unknown[])[2]).toBe(true);
  });

  it('clears the queue and its timer', () => {
    allow(true, false);
    trackUsage('page_view', '/');
    clearUsageQueue();
    expect(queuedUsageCount()).toBe(0);
    clearUsageQueue();
  });

  it('sends a scrubbed error report and limits the rate', async () => {
    allow(false, true);
    expect(errorReportsAllowed()).toBe(true);
    expect(
      await reportError(
        {
          kind: 'Type Error!',
          message: 'bad METAR TTPP 021200Z 09010KT from me@x.org',
          stack: 'at f (https://a/b?c=d)',
        },
        '/history?id=7',
      ),
    ).toBe(true);
    const [, payload] = errors.mock.calls[0] as [string, api.ErrorReportPayload];
    expect(payload).toMatchObject({
      kind: 'Error',
      message: 'bad [report text removed] from [email]',
      page: '/history',
      stack: 'at f (https://a/b)',
    });
    for (let index = 1; index < MAX_ERRORS_PER_MINUTE; index += 1) {
      expect(await reportError({ kind: '!!', message: '' }, '/')).toBe(true);
    }
    expect((errors.mock.calls[1] as [string, api.ErrorReportPayload])[1]).toMatchObject(
      { kind: 'Error', message: 'Unknown error', stack: null },
    );
    expect(await reportError({ kind: 'Error', message: 'x' }, '/')).toBe(false);
  });

  it('reports false when the error report fails', async () => {
    allow(false, true);
    errors.mockRejectedValueOnce(new Error('down'));
    expect(await reportError({ kind: 'Error', message: 'x' }, '/')).toBe(false);
  });

  it('turns thrown values into report parts', () => {
    const error = new RangeError('out');
    expect(errorParts(error)).toMatchObject({ kind: 'RangeError', message: 'out' });
    const noStack = new Error('plain');
    noStack.stack = undefined;
    expect(errorParts(noStack).stack).toBeNull();
    expect(errorParts(42)).toEqual({ kind: 'Error', message: '42', stack: null });
  });

  it('reports uncaught errors and rejections, and flushes on page hide', async () => {
    allow(true, true);
    const stop = installErrorReporting();
    window.dispatchEvent(
      new ErrorEvent('error', { error: new Error('boom'), message: 'boom' }),
    );
    window.dispatchEvent(new ErrorEvent('error', { message: 'no error object' }));
    const rejection = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(rejection, 'reason', { value: 'nope' });
    window.dispatchEvent(rejection);
    trackUsage('page_view', '/');
    window.dispatchEvent(new Event('pagehide'));
    await vi.waitFor(() => expect(errors).toHaveBeenCalledTimes(3));
    expect(events).toHaveBeenCalledTimes(1);
    stop();
    window.dispatchEvent(new ErrorEvent('error', { message: 'after stop' }));
    expect(errors).toHaveBeenCalledTimes(3);
  });
});
