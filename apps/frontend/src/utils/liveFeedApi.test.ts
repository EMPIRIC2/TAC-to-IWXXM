/**
 * Live feed API client builds the query and parses the answer.
 * [Corpus: tests] [Corpus: api]
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchLiveFeed, LIVE_FEED_PAGE_SIZE } from './liveFeedApi';

function answer(): Response {
  return new Response(JSON.stringify({ total: 0, items: [] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchLiveFeed', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends filters and paging, trimming the search', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer());
    const data = await fetchLiveFeed({
      q: ' TTPP ',
      product: 'TAF',
      result: 'err',
      station: 'TTPP',
      limit: 10,
      offset: 20,
    });
    expect(data).toMatchObject({ total: 0, items: [] });
    const url = String(spy.mock.calls[0]?.[0]);
    expect(url).toContain(
      '/live-feed?q=TTPP&product=taf&result=err&station=TTPP&limit=10&offset=20',
    );
  });

  it('sends the report type in lower case so a ?product=METAR preset is not a 422', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer());
    await fetchLiveFeed({ q: 'TTPP', product: 'METAR' });
    const url = String(spy.mock.calls[0]?.[0]);
    expect(url).toContain('product=metar');
    expect(url).not.toContain('product=METAR');
  });

  it('uses the default page and leaves out empty filters', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer());
    const ctl = new AbortController();
    await fetchLiveFeed({ result: '' }, ctl.signal);
    const url = String(spy.mock.calls[0]?.[0]);
    expect(url).toContain(`/live-feed?limit=${LIVE_FEED_PAGE_SIZE}&offset=0`);
  });

  it('fails with the HTTP status on 422', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'bad result' }), { status: 422 }),
    );
    await expect(fetchLiveFeed({})).rejects.toMatchObject({ status: 422 });
  });

  it('M9 sends no Authorization header (the feed is public)', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer());
    await fetchLiveFeed({ q: 'TTPP' });
    const init = spy.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
  });

  it('M8 strips search characters the API refuses before sending', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answer());
    await fetchLiveFeed({ q: ' TT<PP>! ' });
    expect(String(spy.mock.calls[0]?.[0])).toContain('/live-feed?q=TTPP&');
    await fetchLiveFeed({ q: '<>' });
    expect(String(spy.mock.calls[1]?.[0])).toContain('/live-feed?limit=');
  });

  it('M10 normalises unexpected JSON instead of passing it on', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: null, last_hour: null, counts: 3 }), {
        status: 200,
      }),
    );
    const data = await fetchLiveFeed({});
    expect(data.items).toEqual([]);
    expect(data.last_hour).toEqual({
      reports: 0,
      stations: 0,
      errors: 0,
      warnings: 0,
      late: 0,
      capped: false,
    });
    expect(data.counts).toEqual({ all: 0, err: 0, warn: 0, late: 0 });
    expect(data.interval_seconds).toBe(900);
  });
});
