/**
 * Work API client: success, HTTP errors, service down, timeout, offline and cancel.
 * [Corpus: fr FR-086] [Corpus: tests TC-UIR-212]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/test/workApiFake';
import {
  WorkApiError,
  classifyFetchError,
  errorText,
  refusalText,
  formOf,
  linkedSignal,
  postForm,
} from './workApi';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('errorText', () => {
  it('reads string detail, object detail message, or falls back', () => {
    expect(errorText({ detail: 'bad' }, 'x')).toBe('bad');
    expect(errorText({ detail: { message: 'worse' } }, 'x')).toBe('worse');
    expect(errorText({ detail: { code: 1 } }, 'x')).toBe('x');
    expect(errorText({}, 'x')).toBe('x');
    expect(errorText(null, 'x')).toBe('x');
    expect(errorText('text', 'x')).toBe('x');
    // FastAPI validation errors come as a list of { msg }.
    expect(errorText({ detail: [{ msg: 'field required' }] }, 'x')).toBe(
      'field required',
    );
    expect(errorText({ detail: [] }, 'x')).toBe('x');
  });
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

describe('formOf', () => {
  it('skips empty and undefined fields', () => {
    const form = formOf({ a: '1', b: '', c: undefined });
    expect(form.get('a')).toBe('1');
    expect(form.has('b')).toBe(false);
    expect(form.has('c')).toBe(false);
  });
});

describe('refusalText', () => {
  it('gives plain words for rate, size and server errors (ADV-FE-07)', () => {
    expect(refusalText(429, null)).toBe(
      'Too many requests. Wait a minute, then convert again.',
    );
    expect(refusalText(413, { detail: 'Request body too large' })).toBe(
      'The report is too large for the service. Split it into smaller reports.',
    );
    expect(refusalText(500, { detail: 'Internal boom' })).toBe(
      'The conversion service hit an error. Try again in a moment.',
    );
    expect(refusalText(422, { detail: [{ msg: 'field required' }] })).toBe(
      'field required',
    );
    expect(refusalText(400, null)).toBe('The service refused the request.');
  });
});

describe('postForm', () => {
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
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000 }),
    ).rejects.toMatchObject({
      kind: 'http',
      status: 200,
      message: 'The service sent an answer the page could not read. Try again.',
    });
  });

  it('returns JSON on success and sends the bearer token', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ ok: true }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000, token: 'jwt' }),
    ).resolves.toEqual({ ok: true });
    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer jwt');
  });

  it('reads accepted error statuses as answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ detail: { message: 'All failed' } }, 400)),
    );
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000, accept: [400] }),
    ).resolves.toEqual({
      detail: { message: 'All failed' },
    });
  });

  it('throws http for a refused request and offline for a down service', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ detail: 'nope' }, 422)),
    );
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000 }),
    ).rejects.toMatchObject({
      kind: 'http',
      status: 422,
      message: 'nope',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 503 })),
    );
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000 }),
    ).rejects.toMatchObject({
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
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: 'offline' });
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(
      postForm('/x', new FormData(), { timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: 'offline' });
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
    const pending = postForm('/x', new FormData(), { timeoutMs: 50 });
    const check = expect(pending).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(60);
    await check;
  });
});
