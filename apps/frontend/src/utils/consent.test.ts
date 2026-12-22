/**
 * Consent record, client id, Do Not Track, and re-ask interval.
 * [Corpus: fr FR-100] [Corpus: tests TC-UIR3-CONSENT]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CLIENT_ID_STORAGE_KEY,
  CONSENT_EVENT,
  CONSENT_STORAGE_KEY,
  REASK_MONTHS,
  consentNeedsAsking,
  consentResultText,
  doNotTrackSignal,
  forgetConsent,
  getClientId,
  newClientId,
  normalizeConsent,
  readConsent,
  storeConsent,
} from './consent';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('consent', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('makes v4 UUIDs with and without crypto.randomUUID', () => {
    expect(newClientId()).toMatch(UUID);
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
    });
    try {
      expect(newClientId()).toMatch(UUID);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', {
        value: original,
        configurable: true,
      });
    }
  });

  it('keeps one client id per browser and replaces a tampered one', () => {
    const id = getClientId();
    expect(id).toMatch(UUID);
    expect(getClientId()).toBe(id);
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, "x'; DROP TABLE usage_events;--");
    const replaced = getClientId();
    expect(replaced).toMatch(UUID);
    expect(replaced).not.toBe(id);
  });

  it('keeps the client id in memory when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const id = getClientId();
    expect(getClientId()).toBe(id);
  });

  it('stores, reads and announces a choice', () => {
    const heard = vi.fn();
    window.addEventListener(CONSENT_EVENT, heard);
    const record = storeConsent(
      { analytics: true, errorReports: false, source: 'banner' },
      new Date('2026-12-18T14:59:00Z'),
    );
    window.removeEventListener(CONSENT_EVENT, heard);
    expect(record.recordedAt).toBe('2026-12-18T14:59:00.000Z');
    expect(readConsent()).toEqual(record);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('keeps the choice in memory when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const record = storeConsent({
      analytics: false,
      errorReports: true,
      source: 'privacy_page',
    });
    expect(readConsent()).toEqual(record);
  });

  it.each([
    ['not json', '{'],
    [
      'wrong types',
      JSON.stringify({
        analytics: 'yes',
        errorReports: false,
        recordedAt: '2026-01-01',
        source: 'banner',
      }),
    ],
    [
      'bad date',
      JSON.stringify({
        analytics: true,
        errorReports: false,
        recordedAt: 'never',
        source: 'banner',
      }),
    ],
    [
      'bad source',
      JSON.stringify({
        analytics: true,
        errorReports: false,
        recordedAt: '2026-01-01',
        source: 'evil',
      }),
    ],
    ['null', 'null'],
  ])('reads a stored %s as no choice', (_name, stored) => {
    localStorage.setItem(CONSENT_STORAGE_KEY, stored);
    expect(readConsent()).toBeNull();
  });

  it('normalizes a good record and rejects other values', () => {
    expect(normalizeConsent(5)).toBeNull();
    expect(
      normalizeConsent({
        analytics: false,
        errorReports: false,
        recordedAt: '2026-12-18T00:00:00Z',
        source: 'delete',
        extra: 1,
      }),
    ).toEqual({
      analytics: false,
      errorReports: false,
      recordedAt: '2026-12-18T00:00:00Z',
      source: 'delete',
    });
  });

  it('forgets the choice and the id, even when storage is blocked', () => {
    storeConsent({ analytics: true, errorReports: true, source: 'banner' });
    const id = getClientId();
    forgetConsent();
    expect(readConsent()).toBeNull();
    expect(getClientId()).not.toBe(id);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => forgetConsent()).not.toThrow();
  });

  it('reads the Do Not Track and Global Privacy Control signals', () => {
    expect(doNotTrackSignal({ doNotTrack: '1' } as Navigator)).toBe(true);
    expect(
      doNotTrackSignal({ doNotTrack: null, globalPrivacyControl: true } as never),
    ).toBe(true);
    expect(doNotTrackSignal({ doNotTrack: '0' } as Navigator)).toBe(false);
    expect(typeof doNotTrackSignal()).toBe('boolean');
  });

  it('asks when there is no choice or it is older than the re-ask interval', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    expect(consentNeedsAsking(null, now, false)).toBe(true);
    expect(consentNeedsAsking(null, now, true)).toBe(false);
    const fresh = {
      analytics: false,
      errorReports: false,
      recordedAt: '2026-12-01T00:00:00Z',
      source: 'banner' as const,
    };
    expect(consentNeedsAsking(fresh, now, false)).toBe(false);
    const old = new Date(now);
    old.setUTCMonth(old.getUTCMonth() - REASK_MONTHS);
    expect(
      consentNeedsAsking({ ...fresh, recordedAt: old.toISOString() }, now, false),
    ).toBe(true);
  });

  it.each([
    [true, true, 'Usage analytics and error reports are on.'],
    [true, false, 'Usage analytics is on.'],
    [false, true, 'Error reports are on.'],
    [false, false, 'Analytics is off. Nothing is sent.'],
  ])('says the result of analytics=%s errors=%s', (analytics, errors, text) => {
    expect(consentResultText(analytics, errors)).toBe(text);
  });
});
