/**
 * Account actions, local data export and clear, keep-signed-in, rule hits.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  changePassword,
  deleteAccount,
  initialsFor,
  loadAccountDetails,
  saveAccountDetails,
  validateDetails,
  validateNewPassword,
} from './accountApi';
import { storeConsent, readConsent } from './consent';
import { downloadJson } from './downloadJson';
import {
  SESSION_MARK_KEY,
  SESSION_ONLY_KEY,
  endExpiredSessionOnlySignIn,
  rememberKeepSignedIn,
} from './keepSignedIn';
import { buildDataExport, clearLocalData } from './localData';
import * as store from './localWorkSessionStore';
import { countHits, issueCodes, loadRuleHits } from './ruleHits';
import * as supabase from './supabase/client';
import * as sessions from './workSessionApi';

const authMock = (auth: Record<string, unknown>) =>
  vi.spyOn(supabase, 'getSupabaseClient').mockReturnValue({ auth } as never);

describe('account API', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads details from Auth metadata', async () => {
    await expect(loadAccountDetails()).rejects.toThrow('Not signed in');
    localStorage.setItem('access_token', 't');
    const getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          email: 'f@met.example',
          last_sign_in_at: '2026-12-18T10:00:00Z',
          user_metadata: {
            name: 'Ana F',
            organisation: 'Met',
            password_changed_at: '2026-12-01T00:00:00Z',
          },
        },
      },
      error: null,
    });
    authMock({ getUser });
    expect(await loadAccountDetails()).toEqual({
      name: 'Ana F',
      email: 'f@met.example',
      organisation: 'Met',
      passwordChangedAt: '2026-12-01T00:00:00Z',
      lastSignInAt: '2026-12-18T10:00:00Z',
    });
    getUser.mockResolvedValueOnce({
      data: { user: { email: undefined, user_metadata: { name: 5 } } },
      error: null,
    });
    expect(await loadAccountDetails()).toMatchObject({
      name: '',
      email: '',
      passwordChangedAt: null,
      lastSignInAt: null,
    });
    getUser.mockResolvedValueOnce({
      data: { user: { user_metadata: undefined } },
      error: null,
    });
    expect((await loadAccountDetails()).name).toBe('');
    getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'x' } });
    await expect(loadAccountDetails()).rejects.toThrow('could not be loaded');
  });

  it('validates details and passwords', () => {
    expect(validateDetails({ name: '', email: 'bad', organisation: '' })).toMatch(
      /email address/,
    );
    expect(
      validateDetails({ name: 'x'.repeat(121), email: 'a@b.co', organisation: '' }),
    ).toMatch(/120/);
    expect(
      validateDetails({ name: 'A', email: ' a@b.co ', organisation: 'O' }),
    ).toBeNull();
    expect(validateNewPassword('12345', '12345')).toMatch(/6 characters/);
    expect(validateNewPassword('123456', '1234567')).toMatch(/not the same/);
    expect(validateNewPassword('123456', '123456')).toBeNull();
  });

  it('saves details and changes email only when new', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    authMock({ updateUser });
    expect(
      await saveAccountDetails(
        { name: ' A ', email: 'A@B.co', organisation: ' O ' },
        'a@b.co',
      ),
    ).toEqual({
      emailConfirmationSent: false,
    });
    expect(updateUser).toHaveBeenLastCalledWith({
      data: { name: 'A', organisation: 'O' },
    });
    expect(
      (
        await saveAccountDetails(
          { name: 'A', email: 'new@b.co', organisation: '' },
          'a@b.co',
        )
      ).emailConfirmationSent,
    ).toBe(true);
    expect(updateUser).toHaveBeenLastCalledWith({
      email: 'new@b.co',
      data: { name: 'A', organisation: '' },
    });
    updateUser.mockResolvedValueOnce({
      error: { message: 'Email rate limit exceeded' },
    });
    await expect(
      saveAccountDetails({ name: '', email: 'a@b.co', organisation: '' }, 'a@b.co'),
    ).rejects.toThrow('Email rate limit exceeded');
    updateUser.mockResolvedValueOnce({ error: { message: '' } });
    await expect(
      saveAccountDetails({ name: '', email: 'a@b.co', organisation: '' }, 'a@b.co'),
    ).rejects.toThrow('could not be saved');
  });

  it('changes the password and records when', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    authMock({ updateUser });
    await changePassword('secret1', new Date('2026-12-18T00:00:00Z'));
    expect(updateUser).toHaveBeenCalledWith({
      password: 'secret1',
      data: { password_changed_at: '2026-12-18T00:00:00.000Z' },
    });
    updateUser.mockResolvedValueOnce({ error: { message: 'weak' } });
    await expect(changePassword('secret1')).rejects.toThrow('weak');
    updateUser.mockResolvedValueOnce({ error: { message: '' } });
    await expect(changePassword('secret1')).rejects.toThrow('could not be changed');
  });

  it('deletes the account through the API with every failure worded', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ deleted: true, deleted_work_sessions: 4 }), {
        status: 200,
      }),
    );
    expect(await deleteAccount('tok', 'cid')).toEqual({ deletedWorkSessions: 4 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/account\?client_id=cid$/);
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await deleteAccount('tok', 'cid')).toEqual({ deletedWorkSessions: 0 });
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    await expect(deleteAccount('tok', 'cid')).rejects.toThrow('sign-in has expired');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 502 }));
    await expect(deleteAccount('tok', 'cid')).rejects.toThrow('Nothing was removed');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(deleteAccount('tok', 'cid')).rejects.toThrow('could not be reached');
  });

  it.each([
    ['Ana Maria Forde', '', 'AF'],
    ['Ana', '', 'AN'],
    ['', 'zed@x.org', 'ZE'],
    ['  ', '', '?'],
  ])('initials of %s / %s', (name, email, initials) => {
    expect(initialsFor(name, email)).toBe(initials);
  });
});

describe('local data', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('exports local and synced history with every setting', async () => {
    vi.spyOn(store, 'exportLocalWorkSessions').mockResolvedValue({
      schema: 'tac-work-sessions-export-v1',
      exported_at: 'x',
      sessions: [],
    });
    const list = vi
      .spyOn(sessions, 'listWorkSessions')
      .mockResolvedValueOnce({
        items: [{ id: '1' }, { id: '2' }],
        total: 3,
        page: 1,
        limit: 100,
      } as never)
      .mockResolvedValueOnce({
        items: [{ id: '3' }],
        total: 3,
        page: 2,
        limit: 100,
      } as never);
    storeConsent({ analytics: true, errorReports: false, source: 'banner' });
    const doc = await buildDataExport('tok');
    expect(doc.schema).toBe('tac-to-iwxxm-export-v1');
    expect(doc.synced_history).toHaveLength(3);
    expect(list).toHaveBeenCalledTimes(2);
    expect(doc.settings.consent).toMatchObject({ analytics: true });
    const guest = await buildDataExport();
    expect(guest.synced_history).toEqual([]);
  });

  it('stops paging when the server returns an empty page and survives no IndexedDB', async () => {
    vi.spyOn(store, 'exportLocalWorkSessions').mockRejectedValue(new Error('no idb'));
    vi.spyOn(sessions, 'listWorkSessions').mockResolvedValue({
      items: [],
      total: 9,
      page: 1,
      limit: 100,
    } as never);
    const doc = await buildDataExport('tok');
    expect(doc.local_history).toBeNull();
    expect(doc.synced_history).toEqual([]);
  });

  it('clears app keys but keeps the sign-in', async () => {
    const clear = vi.spyOn(store, 'clearLocalWorkSessions').mockResolvedValue();
    localStorage.setItem('access_token', 't');
    localStorage.setItem('refresh_token', 'r');
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('metar_converter_preferences', '{}');
    localStorage.setItem('tac-to-iwxxm.display-preferences', '{}');
    localStorage.setItem('other-site', 'keep');
    storeConsent({ analytics: true, errorReports: false, source: 'banner' });
    sessionStorage.setItem('x', '1');
    const removed = await clearLocalData();
    expect(removed).toBeGreaterThanOrEqual(4);
    expect(localStorage.getItem('access_token')).toBe('t');
    expect(localStorage.getItem('other-site')).toBe('keep');
    expect(localStorage.getItem('theme')).toBeNull();
    expect(readConsent()).toBeNull();
    expect(sessionStorage.length).toBe(0);
    expect(clear).toHaveBeenCalled();
    clear.mockRejectedValueOnce(new Error('no idb'));
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    localStorage.setItem('theme', 'dark');
    await expect(clearLocalData()).resolves.toBe(0);
  });

  it('downloads JSON through a temporary link', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const create = vi.fn().mockReturnValue('blob:1');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    downloadJson('a.json', { a: 1 });
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:1');
    expect(document.querySelector('a[download]')).toBeNull();
  });
});

describe('keep me signed in', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('removes a session-only sign-in after the browser closed', () => {
    rememberKeepSignedIn(false);
    localStorage.setItem('access_token', 't');
    localStorage.setItem('sb-abc-auth-token', 'x');
    localStorage.setItem('unrelated', 'keep');
    expect(endExpiredSessionOnlySignIn()).toBe(false);
    sessionStorage.removeItem(SESSION_MARK_KEY);
    expect(endExpiredSessionOnlySignIn()).toBe(true);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('sb-abc-auth-token')).toBeNull();
    expect(localStorage.getItem(SESSION_ONLY_KEY)).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
  });

  it('keeps a remembered sign-in', () => {
    rememberKeepSignedIn(false);
    rememberKeepSignedIn(true);
    sessionStorage.clear();
    localStorage.setItem('access_token', 't');
    expect(endExpiredSessionOnlySignIn()).toBe(false);
    expect(localStorage.getItem('access_token')).toBe('t');
  });

  it('does nothing when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => rememberKeepSignedIn(false)).not.toThrow();
    expect(endExpiredSessionOnlySignIn()).toBe(false);
  });
});

describe('rule hits', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('counts each code once per report and skips deleted reports', () => {
    expect(issueCodes('nope').size).toBe(0);
    expect([
      ...issueCodes([
        { code: 'A' },
        { code: 'A' },
        { code: ' ' },
        null,
        'x',
        { code: 5 },
      ]),
    ]).toEqual(['A']);
    expect(
      countHits([
        { issues: [{ code: 'A' }, { code: 'B' }, { code: 'A' }] },
        { issues: [{ code: 'A' }] },
        { issues: [{ code: 'A' }], deleted_at: '2026-12-01' },
        {},
      ]),
    ).toEqual({ A: 2, B: 1 });
  });

  it('reads hits from the API when signed in and from this browser otherwise', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ hits: { A: 3 } }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadRuleHits('tok')).toEqual({ A: 3 });
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].headers).toMatchObject(
      { Authorization: 'Bearer tok' },
    );
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await loadRuleHits('tok')).toEqual({});
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    expect(await loadRuleHits('tok')).toEqual({});
    vi.spyOn(store, 'listLocalWorkSessions').mockResolvedValueOnce({
      items: [{ issues: [{ code: 'B' }] }],
      total: 1,
    } as never);
    expect(await loadRuleHits()).toEqual({ B: 1 });
    vi.spyOn(store, 'listLocalWorkSessions').mockRejectedValueOnce(new Error('no idb'));
    expect(await loadRuleHits()).toEqual({});
  });
});
