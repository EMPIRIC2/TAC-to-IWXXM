/**
 * Time, converting and dissemination preferences, the Preferences draft, and
 * account sync. [Corpus: fr FR-099] [Corpus: tech-spec TR-10]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  APP_PREFERENCES_EVENT,
  APP_PREFERENCES_STORAGE_KEY,
  CONVERTER_PREFERENCES_STORAGE_KEY,
  defaultAppPreferences,
  formatUtcDateTime,
  formatUtcTime,
  normalizeAppPreferences,
  readAppPreferences,
  writeAppPreferences,
} from './appPreferences';
import { readDisplayPreferences } from './displayPreferences';
import {
  PREFERENCES_SAVED_AT_KEY,
  accessibilityAnswer,
  appearanceAnswer,
  coerceTheme,
  convertingAnswer,
  defaultDraft,
  disseminationAnswer,
  draftsDiffer,
  newerAccountDraft,
  pushDraftToAccount,
  savedDraft,
  storeDraft,
} from './preferencesDraft';
import * as supabase from './supabase/client';

describe('app preferences', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('defaults as drawn', () => {
    expect(readAppPreferences()).toEqual(defaultAppPreferences());
    expect(defaultAppPreferences()).toMatchObject({
      showLocalTime: true,
      defaultReportType: 'auto',
      keepRemarks: true,
    });
  });

  it('normalizes bad fields to defaults', () => {
    expect(
      normalizeAppPreferences({
        showLocalTime: 'yes',
        defaultReportType: 'BOGUS',
        channel: 'fax',
        format: 'both',
        keepRemarks: false,
      }),
    ).toMatchObject({
      showLocalTime: true,
      defaultReportType: 'auto',
      channel: 'wis2',
      format: 'both',
      keepRemarks: false,
    });
    expect(normalizeAppPreferences(null)).toEqual(defaultAppPreferences());
    localStorage.setItem(APP_PREFERENCES_STORAGE_KEY, '{oops');
    expect(readAppPreferences()).toEqual(defaultAppPreferences());
  });

  it('writes, mirrors the report type to Convert, keeps other Convert keys, and announces', () => {
    localStorage.setItem(
      CONVERTER_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ outputFileExtension: '.iwxxm' }),
    );
    const heard = vi.fn();
    window.addEventListener(APP_PREFERENCES_EVENT, heard);
    writeAppPreferences({ ...defaultAppPreferences(), defaultReportType: 'TAF' });
    window.removeEventListener(APP_PREFERENCES_EVENT, heard);
    expect(readAppPreferences().defaultReportType).toBe('TAF');
    expect(
      JSON.parse(localStorage.getItem(CONVERTER_PREFERENCES_STORAGE_KEY) as string),
    ).toEqual({
      outputFileExtension: '.iwxxm',
      product: 'TAF',
      glossaryHoverEnabled: true,
    });
    expect(heard).toHaveBeenCalled();
  });

  it('replaces a broken Convert record and survives blocked storage', () => {
    localStorage.setItem(CONVERTER_PREFERENCES_STORAGE_KEY, '"text"');
    writeAppPreferences(defaultAppPreferences());
    expect(
      JSON.parse(localStorage.getItem(CONVERTER_PREFERENCES_STORAGE_KEY) as string),
    ).toEqual({ product: 'auto', glossaryHoverEnabled: true });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(writeAppPreferences(defaultAppPreferences())).toEqual(
      defaultAppPreferences(),
    );
  });

  it('formats UTC with and without local time', () => {
    const date = new Date('2026-12-18T18:02:00Z');
    const offset = vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(240);
    vi.spyOn(Date.prototype, 'getHours').mockReturnValue(14);
    vi.spyOn(Date.prototype, 'getMinutes').mockReturnValue(2);
    expect(formatUtcTime(date, true)).toBe('18:02 UTC (14:02 local)');
    expect(formatUtcTime(date, false)).toBe('18:02 UTC');
    expect(formatUtcDateTime(date, false)).toBe('18 Dec 2026, 18:02 UTC');
    offset.mockReturnValue(0);
    expect(formatUtcTime(date, true)).toBe('18:02 UTC');
  });
});

describe('preferences draft', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('builds, compares and stores drafts', () => {
    expect(coerceTheme('hcd')).toBe('hcd');
    expect(coerceTheme('neon')).toBe('system');
    const saved = savedDraft('dark');
    expect(saved.theme).toBe('dark');
    expect(draftsDiffer(saved, { ...saved })).toBe(false);
    const next = {
      ...defaultDraft(),
      display: { ...defaultDraft().display, textSize: 'large' as const },
    };
    expect(draftsDiffer(saved, next)).toBe(true);
    storeDraft(next, new Date('2026-12-18T00:00:00Z'));
    expect(readDisplayPreferences().textSize).toBe('large');
    expect(localStorage.getItem(PREFERENCES_SAVED_AT_KEY)).toBe(
      '2026-12-18T00:00:00.000Z',
    );
  });

  it('stores even when the saved-at key cannot be written', () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === PREFERENCES_SAVED_AT_KEY) {
        throw new Error('blocked');
      }
      setItem.call(this, key, value);
    });
    expect(storeDraft(defaultDraft()).theme).toBe('system');
  });

  it('writes answer lines', () => {
    const d = defaultDraft();
    expect(appearanceAnswer('system')).toBe('Theme: match system.');
    expect(appearanceAnswer('hc')).toBe('Theme: high contrast.');
    expect(accessibilityAnswer(d.display)).toBe('Standard colours. Standard text.');
    expect(
      accessibilityAnswer({ ...d.display, colourVision: 'rg', largerReportText: true }),
    ).toBe('Red-green safe colours. Standard text, larger report text.');
    expect(convertingAnswer(d.app)).toBe('Auto-detect the report type. Keep remarks.');
    expect(
      convertingAnswer({ ...d.app, defaultReportType: 'TAF', keepRemarks: false }),
    ).toBe('TAF by default. Leave out remarks.');
    expect(disseminationAnswer(d.app)).toBe('Send TAC through the CMO WIS2 node.');
    expect(disseminationAnswer({ ...d.app, channel: 'edis', format: 'both' })).toBe(
      'Send TAC and IWXXM through EDIS email.',
    );
  });

  it('pushes to the account only when signed in', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    vi.spyOn(supabase, 'getSupabaseClient').mockReturnValue({
      auth: { updateUser },
    } as never);
    expect(await pushDraftToAccount(defaultDraft())).toBe(false);
    localStorage.setItem('access_token', 't');
    expect(
      await pushDraftToAccount(defaultDraft(), new Date('2026-12-18T00:00:00Z')),
    ).toBe(true);
    expect(updateUser).toHaveBeenCalledWith({
      data: {
        preferences: defaultDraft(),
        preferences_saved_at: '2026-12-18T00:00:00.000Z',
      },
    });
    updateUser.mockResolvedValueOnce({ error: { message: 'no' } });
    expect(await pushDraftToAccount(defaultDraft())).toBe(false);
    updateUser.mockRejectedValueOnce(new Error('offline'));
    expect(await pushDraftToAccount(defaultDraft())).toBe(false);
  });

  it('pulls the account copy only when it is newer and well formed', async () => {
    const getUser = vi.fn();
    vi.spyOn(supabase, 'getSupabaseClient').mockReturnValue({
      auth: { getUser },
    } as never);
    expect(await newerAccountDraft()).toBeNull();
    localStorage.setItem('access_token', 't');
    const meta = (preferences: unknown, at: unknown) => ({
      data: { user: { user_metadata: { preferences, preferences_saved_at: at } } },
    });
    getUser.mockResolvedValueOnce(
      meta(
        {
          theme: 'dark',
          display: { textSize: 'large' },
          app: { showLocalTime: false },
        },
        '2026-12-18T00:00:00Z',
      ),
    );
    expect(await newerAccountDraft()).toMatchObject({
      theme: 'dark',
      display: { textSize: 'large' },
      app: { showLocalTime: false },
    });
    localStorage.setItem(PREFERENCES_SAVED_AT_KEY, '2026-12-19T00:00:00Z');
    getUser.mockResolvedValueOnce(meta({ theme: 'dark' }, '2026-12-18T00:00:00Z'));
    expect(await newerAccountDraft()).toBeNull();
    getUser.mockResolvedValueOnce(meta(undefined, 'bad'));
    expect(await newerAccountDraft()).toBeNull();
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect(await newerAccountDraft()).toBeNull();
    getUser.mockRejectedValueOnce(new Error('offline'));
    expect(await newerAccountDraft()).toBeNull();
  });
});
