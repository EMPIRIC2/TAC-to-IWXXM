/**
 * Dissemination API client: paths, methods, bodies, Bearer token.
 * [Corpus: tests] [Corpus: api]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from './disseminationApi';

const fetchMock = vi.fn();

/**
 * JSON response.
 *
 * @param body - Body
 * @param status - Status
 * @returns Response
 */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Last request.
 *
 * @returns URL, method, body and auth header
 */
function last() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  const headers = init.headers as Record<string, string>;
  return {
    url: String(url).replace(/^.*\/api\/v1/, ''),
    method: init.method,
    body: init.body ? JSON.parse(String(init.body)) : undefined,
    auth: headers.Authorization,
  };
}

describe('disseminationApi', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads status, defaults, contacts and drafts', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ sending_connected: false, channels: [], sent_log: [] }),
    );
    expect((await api.getDissemStatus('t')).sending_connected).toBe(false);
    expect(last()).toMatchObject({
      url: '/dissemination/status',
      method: 'GET',
      auth: 'Bearer t',
    });
    fetchMock.mockResolvedValueOnce(json({ stations: [{ icao: 'TTPP' }], count: 1 }));
    expect(await api.listStationDefaults('t')).toEqual([{ icao: 'TTPP' }]);
    fetchMock.mockResolvedValueOnce(json({ contacts: [{ id: 'c' }], count: 1 }));
    expect(await api.listContacts('t')).toEqual([{ id: 'c' }]);
    fetchMock.mockResolvedValueOnce(json({ drafts: [{ id: 'd' }], count: 1 }));
    expect(await api.listDrafts('t')).toEqual([{ id: 'd' }]);
    fetchMock.mockResolvedValueOnce(json({ id: 'd' }));
    await api.getDraft('t', 'd 1');
    expect(last().url).toBe('/dissemination/drafts/d%201');
  });

  it('writes defaults and contacts', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({})));
    const input = { metar_ttaaii: 'SATD31', taf_ttaaii: null, cccc: null };
    await api.saveStationDefault('t', 'TTPP', input);
    expect(last()).toMatchObject({
      url: '/dissemination/station-defaults/TTPP',
      method: 'PATCH',
      body: input,
    });
    const contact = {
      name: 'A',
      channel: 'edis' as const,
      address: 'a@b.org',
      products: ['METAR'],
    };
    await api.createContact('t', contact);
    expect(last()).toMatchObject({
      url: '/dissemination/contacts',
      method: 'POST',
      body: contact,
    });
    await api.updateContact('t', 'c1', contact);
    expect(last()).toMatchObject({
      url: '/dissemination/contacts/c1',
      method: 'PATCH',
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.deleteContact('t', 'c1');
    expect(last()).toMatchObject({
      url: '/dissemination/contacts/c1',
      method: 'DELETE',
    });
  });

  it('builds and checks headings, saves and deletes drafts', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({})));
    const reports = [{ product: 'METAR' as const, tac: 'METAR TTPP 111800Z=' }];
    await api.buildHeading('t', reports);
    expect(last()).toMatchObject({
      url: '/dissemination/heading',
      method: 'POST',
      body: { reports },
    });
    const values = {
      t1t2: 'SA',
      a1a2: 'TD',
      ii: '31',
      cccc: 'TTPP',
      yygggg: '111800',
      bbb: null,
    };
    await api.checkHeading('t', values);
    expect(last()).toMatchObject({ url: '/dissemination/heading/check', body: values });
    const payload = {
      title: 'x',
      reports,
      format: 'tac' as const,
      heading: values,
      overrides: [],
      channel: 'wis2' as const,
      contact_id: null,
      topic: null,
      subject: null,
    };
    await api.saveDraft('t', payload);
    expect(last()).toMatchObject({ url: '/dissemination/drafts', method: 'POST' });
    await api.saveDraft('t', payload, 'd1');
    expect(last()).toMatchObject({ url: '/dissemination/drafts/d1', method: 'PATCH' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.deleteDraft('t', 'd1');
    expect(last()).toMatchObject({ url: '/dissemination/drafts/d1', method: 'DELETE' });
  });

  it('M4: reads History sessions with a signal and the Beta timeout', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      );
      const pending = api.listDissemSessions('t', new AbortController().signal);
      const caught = pending.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await caught).toMatchObject({ name: 'BetaApiError', status: 0 });
      expect(last()).toMatchObject({
        url: '/work-sessions?limit=50',
        method: 'GET',
        auth: 'Bearer t',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('M4: gives a 401 from History as a BetaApiError', async () => {
    fetchMock.mockResolvedValueOnce(json({ detail: 'Not signed in.' }, 401));
    await expect(api.listDissemSessions('t')).rejects.toMatchObject({ status: 401 });
  });

  it('M2: reads the full topics from WIS2 setup, or none', async () => {
    const topic = 'origin/a/wis2/tt-cmo/data/recommended/weather/aviation/metar';
    fetchMock.mockResolvedValueOnce(json({ topics: [topic] }));
    expect(await api.listWis2Topics('t')).toEqual([topic]);
    expect(last()).toMatchObject({ url: '/wis2-setup', auth: 'Bearer t' });
    fetchMock.mockResolvedValueOnce(json({}));
    expect(await api.listWis2Topics('t')).toEqual([]);
    fetchMock.mockResolvedValueOnce(json({ detail: 'x' }, 500));
    expect(await api.listWis2Topics('t')).toEqual([]);
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(api.listWis2Topics('t', controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
