/**
 * Beta page HTTP helper: headers, JSON, errors, timeouts and aborts.
 * [Corpus: api] [Corpus: tests]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  BETA_API_TIMEOUT_MS,
  BetaApiError,
  betaJson,
  betaQuery,
  betaRequest,
  isAbortError,
} from './betaApi';

/** JSON response with a status. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('betaJson', () => {
  it('sends a GET with Accept only and parses the answer', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ a: 1 }));
    await expect(betaJson('/live-feed')).resolves.toEqual({ a: 1 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/v1\/live-feed$/);
    expect(init?.method).toBe('GET');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(init?.body).toBeUndefined();
  });

  it('sends the token and a JSON body', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ ok: true }));
    await betaJson('/station-health/schedules/TTPP', {
      method: 'PATCH',
      token: 'jwt',
      body: { a: 1 },
    });
    const init = fetchMock.mock.calls[0]![1];
    expect(init?.headers).toEqual({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer jwt',
    });
    expect(init?.body).toBe('{"a":1}');
  });

  it('gives undefined for 204', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    );
    await expect(betaJson('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it.each([
    [{ detail: 'Sign in' }, 'Sign in'],
    [{ detail: [{ msg: 'Value error, bad heading' }] }, 'Value error, bad heading'],
    [{ detail: [{ loc: ['x'] }] }, 'HTTP 422'],
    [{ detail: [] }, 'HTTP 422'],
    [{ detail: '' }, 'HTTP 422'],
    [{}, 'HTTP 422'],
  ])('reads the error detail %j', async (body, message) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(body, 422));
    const error = await betaJson('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BetaApiError);
    expect((error as BetaApiError).status).toBe(422);
    expect((error as BetaApiError).message).toBe(message);
  });

  it('falls back to the status when the error is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('oops', { status: 500 }),
    );
    await expect(betaJson('/x')).rejects.toMatchObject({
      status: 500,
      message: 'HTTP 500',
    });
  });
});

describe('betaRequest', () => {
  it('turns a network failure into status 0', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(betaRequest('/x')).rejects.toMatchObject({
      name: 'BetaApiError',
      status: 0,
    });
  });

  it('times out after the given time', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const pending = betaRequest('/x', { timeoutMs: 50 }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(60);
    await expect(pending).resolves.toMatchObject({ status: 0 });
  });

  it('uses the default timeout', () => {
    expect(BETA_API_TIMEOUT_MS).toBe(20_000);
  });

  it('passes the caller abort on as an AbortError', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const controller = new AbortController();
    const pending = betaRequest('/x', { signal: controller.signal }).catch(
      (e: unknown) => e,
    );
    controller.abort();
    const error = await pending;
    expect(isAbortError(error)).toBe(true);
  });
});

describe('isAbortError and betaQuery', () => {
  it('tells an abort from other errors', () => {
    expect(isAbortError(new DOMException('x', 'AbortError'))).toBe(true);
    expect(isAbortError(new DOMException('x', 'NotFoundError'))).toBe(false);
    expect(isAbortError(new Error('x'))).toBe(false);
  });

  it('keeps defined, non-empty values only', () => {
    expect(betaQuery({ a: '1', b: '', c: undefined, d: 0 })).toBe('?a=1&d=0');
    expect(betaQuery({})).toBe('');
    expect(betaQuery({ q: 'a b&c' })).toBe('?q=a+b%26c');
  });
});
