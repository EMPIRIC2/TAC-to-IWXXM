/**
 * Work API client: success, HTTP errors, service down, timeout, offline and cancel.
 * [Corpus: fr FR-086] [Corpus: tests TC-UIR-212]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/test/workApiFake';
import {
  WorkApiError,
  classifyFetchError,
  refusalText,
  linkedSignal,
  postJson,
} from './workApi';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('WorkApiError', () => {
  it('names a short code', () => {
    expect(new WorkApiError('http', 'm', 422).code).toBe('HTTP 422');
    expect(new WorkApiError('timeout', 'm').code).toBe('TIMEOUT');
    expect(new WorkApiError('offline', 'm').code).toBe('NETWORK_ERROR');
    expect(new WorkApiError('aborted', 'm').name).toBe('WorkApiError');
  });
});

describe('classifyFetchError', () => {
  it('keeps work errors, then timeout, abort and network failure', () => {
    const own = new WorkApiError('http', 'm', 400);
    expect(classifyFetchError(own, false)).toBe(own);
    expect(classifyFetchError(new Error('x'), true).kind).toBe('timeout');
    expect(classifyFetchError(new DOMException('a', 'AbortError'), false).kind).toBe(
      'aborted',
    );
    expect(classifyFetchError(new TypeError('Failed to fetch'), false).kind).toBe(
      'offline',
    );
  });
});

describe('linkedSignal', () => {
  it('aborts on the outer signal, on an already aborted signal, and on timeout', () => {
    vi.useFakeTimers();
    const outer = new AbortController();
    const link = linkedSignal(outer.signal, 1000);
    outer.abort();
    expect(link.signal.aborted).toBe(true);
    expect(link.timedOut()).toBe(false);
    link.dispose();

    const pre = new AbortController();
    pre.abort();
    expect(linkedSignal(pre.signal, 1000).signal.aborted).toBe(true);

    const timed = linkedSignal(undefined, 1000);
    vi.advanceTimersByTime(1000);
    expect(timed.signal.aborted).toBe(true);
    expect(timed.timedOut()).toBe(true);
    timed.dispose();
  });
});

describe('refusalText', () => {
  it('gives plain words for rate, size and server errors (ADV-FE-07)', () => {
    expect(refusalText(429, null)).toBe(
      'Too many requests. Wait a minute, then convert again.',
    );
    expect(refusalText(413, { message: 'Request body too large' })).toBe(
      'The report is too large for the service. Split it into smaller reports.',
    );
    expect(refusalText(500, { message: 'Internal boom' })).toBe(
      'The conversion service hit an error. Try again in a moment.',
    );
    expect(refusalText(422, { message: 'field required' })).toBe('field required');
    expect(refusalText(400, null)).toBe('The service refused the request.');
  });
});

describe('postJson', () => {
  it.each([
    ['invalid JSON', '{"segments": ['],
    ['an empty body', ''],
    ['null', 'null'],
    ['a list', '[]'],
  ])('refuses a 200 answer with %s (ADV-FE-06)', async (_label, body) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status: 200 })),
    );
    await expect(postJson('/x', { a: 1 }, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'http',
      status: 200,
      message: 'The service sent an answer the page could not read. Try again.',
    });
  });

  it('sends JSON with the bearer token and returns the answer', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ ok: true }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      postJson('/x', { a: 1 }, { timeoutMs: 1000, token: 'jwt' }),
    ).resolves.toEqual({ ok: true });
    const init = fetchMock.mock.calls[0]![1]!;
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer jwt',
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe('{"a":1}');
  });

  it('throws http for a refused request and offline for a down service', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ code: 'x', message: 'nope' }, 422)),
    );
    await expect(postJson('/x', { a: 1 }, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'http',
      status: 422,
      message: 'nope',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 503 })),
    );
    await expect(postJson('/x', { a: 1 }, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'offline',
      status: 503,
      message: 'HTTP 503',
    });
  });

  it('throws offline when the network fails or the browser is offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(postJson('/x', { a: 1 }, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'offline',
    });
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(postJson('/x', { a: 1 }, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'offline',
    });
    online.mockRestore();
  });

  it('throws timeout when the service does not answer in time', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('a', 'AbortError')),
            );
          }),
      ),
    );
    const pending = postJson('/x', { a: 1 }, { timeoutMs: 50 });
    const check = expect(pending).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(60);
    await check;
  });
});
