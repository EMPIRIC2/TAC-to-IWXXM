/**
 * Privacy API client and consent actions. [Corpus: api §Privacy] [Corpus: fr FR-100]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetConsent, getClientId, readConsent } from './consent';
import {
  chooseConsent,
  deleteCollectedData,
  forgetLocalConsent,
} from './consentActions';
import {
  PrivacyApiError,
  deletePrivacyData,
  exportPrivacyData,
  postConsent,
  postErrorReport,
  postUsageEvents,
} from './privacyApi';
import * as analytics from './usageAnalytics';

const okJson = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('privacy API client', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('posts consent with snake_case fields and JSON headers', async () => {
    fetchMock.mockResolvedValue(okJson({ analytics: true }, 201));
    await postConsent('id-1', {
      analytics: true,
      errorReports: false,
      source: 'banner',
      dnt: false,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/privacy\/consent$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: 'id-1',
      analytics: true,
      error_reports: false,
      source: 'banner',
      dnt: false,
    });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe(
      'application/json',
    );
  });

  it('sends events, error reports, export and delete to their routes', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(okJson({ accepted: 1 })));
    await postUsageEvents('id', [], true);
    await postErrorReport('id', {
      kind: 'E',
      message: 'm',
      page: '/',
      occurred_at: 'now',
    });
    await exportPrivacyData('a b');
    await deletePrivacyData('a&b');
    const urls = fetchMock.mock.calls.map((call) => call[0] as string);
    expect(urls[0]).toMatch(/\/privacy\/events$/);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].keepalive).toBe(true);
    expect(urls[1]).toMatch(/\/privacy\/error-reports$/);
    expect(urls[2]).toMatch(/\/privacy\/export$/);
    expect(urls[3]).toMatch(/\/privacy\/delete$/);
    const exportInit = (fetchMock.mock.calls[2] as [string, RequestInit])[1];
    expect(exportInit.method).toBe('POST');
    expect(JSON.parse(exportInit.body as string)).toEqual({ client_id: 'a b' });
    const deleteInit = (fetchMock.mock.calls[3] as [string, RequestInit])[1];
    expect(deleteInit.method).toBe('POST');
    expect(JSON.parse(deleteInit.body as string)).toEqual({ client_id: 'a&b' });
    expect(urls.every((url) => !url.includes('client_id'))).toBe(true);
  });

  it('raises a status error for a refused call and 0 when unreachable', async () => {
    fetchMock.mockResolvedValueOnce(
      okJson({ detail: { code: 'analytics_consent_required' } }, 403),
    );
    await expect(postUsageEvents('id', [])).rejects.toMatchObject({
      status: 403,
      name: 'PrivacyApiError',
    });
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const error = await exportPrivacyData('id').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PrivacyApiError);
    expect((error as PrivacyApiError).status).toBe(0);
  });
});

describe('consent actions', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stores the choice, records it on the server, and counts the change', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJson({}, 201));
    vi.stubGlobal('fetch', fetchMock);
    const track = vi.spyOn(analytics, 'trackUsage').mockReturnValue(true);
    const result = await chooseConsent(true, true, 'banner');
    expect(result.recordedOnServer).toBe(true);
    expect(readConsent()).toMatchObject({
      analytics: true,
      errorReports: true,
      source: 'banner',
    });
    expect(track).toHaveBeenCalledWith('consent_changed', '/');
    await chooseConsent(true, false, 'privacy_page');
    expect(track).toHaveBeenLastCalledWith('consent_changed', '/privacy');
  });

  it('keeps the choice locally and drops the queue when the server is down and analytics is off', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    const clear = vi.spyOn(analytics, 'clearUsageQueue');
    const result = await chooseConsent(false, false, 'banner');
    expect(result.recordedOnServer).toBe(false);
    expect(readConsent()).toMatchObject({ analytics: false });
    expect(clear).toHaveBeenCalled();
  });

  it('deletes collected data and records both off', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          okJson({ deleted_usage_events: 3, deleted_error_reports: 1 }),
        ),
    );
    const result = await deleteCollectedData();
    expect(result).toEqual({ deleted_usage_events: 3, deleted_error_reports: 1 });
    expect(readConsent()).toMatchObject({
      analytics: false,
      errorReports: false,
      source: 'delete',
    });
  });

  it('changes nothing locally when delete fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okJson({}, 503)));
    await chooseConsent(true, true, 'banner').catch(() => undefined);
    await expect(deleteCollectedData()).rejects.toMatchObject({ status: 503 });
    expect(readConsent()).toMatchObject({ analytics: true });
  });

  it('forgets the local choice and id', () => {
    const id = getClientId();
    forgetLocalConsent();
    expect(readConsent()).toBeNull();
    expect(getClientId()).not.toBe(id);
  });
});
