/**
 * One HTTP helper for the Beta pages' API calls: JSON in and out, an
 * optional Bearer token, a timeout, and one error type that keeps the HTTP
 * status so a page can say "sign in" for 401 and "not found" for 404.
 * [Corpus: api] [Corpus: tech-spec TR-13 TR-16]
 */

import { apiUrl } from './apiBase';

/** Default time a Beta page waits for the API. */
export const BETA_API_TIMEOUT_MS = 20_000;

/**
 * Failed Beta API call. `status` is 0 when the API did not answer.
 * @example
 * const _ = true;
 */
export class BetaApiError extends Error {
  /** HTTP status, or 0 for a network error or a timeout. */
  readonly status: number;

  /**
   * Build the error.
   *
   * @param status - HTTP status, or 0
   * @param message - Message from the API, or a fallback
   * @example
   * const _ = true;
   */
  constructor(status: number, message: string) {
    super(message);
    this.name = 'BetaApiError';
    this.status = status;
  }
}

/**
 * Options for {@link betaRequest}.
 * @example
 * const _ = true;
 */
export interface BetaRequestOptions {
  /** HTTP method; GET when absent. */
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** Bearer token of the signed-in operator. */
  token?: string;
  /** JSON body. */
  body?: unknown;
  /** Caller's abort signal. */
  signal?: AbortSignal;
  /** Time to wait before giving up. */
  timeoutMs?: number;
}

/**
 * Read the `detail` the API sends with an error, or fall back to the status.
 *
 * @param response - Failed response
 * @returns Message for the operator
 * @example
 * const _ = true;
 */
async function errorDetail(response: Response): Promise<string> {
  const fallback = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string' && body.detail) {
      return body.detail;
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: unknown };
      return typeof first.msg === 'string' ? first.msg : fallback;
    }
  } catch {
    // Not JSON: keep the fallback.
  }
  return fallback;
}

/**
 * Build the request headers.
 *
 * @param token - Bearer token
 * @param hasBody - Whether a JSON body is sent
 * @returns Headers
 * @example
 * const _ = true;
 */
function requestHeaders(token: string | undefined, hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Send one request and return the raw response, failing on a non-2xx
 * status, a network error or the timeout.
 *
 * @param path - API path such as `/live-feed`
 * @param options - Method, token, body, signal, timeout
 * @returns The response
 * @example
 * const _ = true;
 */
export async function betaRequest(
  path: string,
  options: BetaRequestOptions = {},
): Promise<Response> {
  const response = await fetchWithTimeout(path, options);
  if (!response.ok) {
    throw new BetaApiError(response.status, await errorDetail(response));
  }
  return response;
}

/**
 * Call `fetch` with the caller's signal and a timeout; a network failure or
 * the timeout becomes a status-0 {@link BetaApiError}, a caller abort an
 * AbortError.
 *
 * @param path - API path
 * @param options - Request options
 * @returns The response, any status
 * @example
 * const _ = true;
 */
async function fetchWithTimeout(
  path: string,
  options: BetaRequestOptions,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? BETA_API_TIMEOUT_MS,
  );
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort);
  const hasBody = options.body !== undefined;
  try {
    return await fetch(apiUrl(path), {
      method: options.method ?? 'GET',
      headers: requestHeaders(options.token, hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    throw new BetaApiError(0, 'The service did not answer.');
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Send one request and parse the JSON answer. A 204 answer gives `undefined`.
 *
 * @param path - API path such as `/live-feed`
 * @param options - Method, token, body, signal, timeout
 * @returns Parsed JSON
 * @example
 * const _ = true;
 */
export async function betaJson<T>(
  path: string,
  options: BetaRequestOptions = {},
): Promise<T> {
  const response = await betaRequest(path, options);
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Whether an error means the caller was aborted (a page left, a filter
 * changed) so it should be ignored.
 *
 * @param error - Caught value
 * @returns True for an AbortError
 * @example
 * const _ = true;
 */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Build a query string from defined, non-empty values.
 *
 * @param params - Query values
 * @returns `?a=1&b=2`, or an empty string
 * @example
 * const _ = true;
 */
export function betaQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
