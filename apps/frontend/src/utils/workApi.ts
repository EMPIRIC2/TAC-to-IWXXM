/**
 * HTTP client for the Convert flow: decode, lint, convert and validate.
 * One error type says whether the service was unreachable, timed out,
 * refused the request, or the operator cancelled.
 * [Corpus: api §POST /api/v1/convert §decode-tac §lint-tac §validate]
 * [Corpus: fr FR-086]
 */
import { apiUrl, productApiHeaders } from './apiBase';
import { apiErrorMessage } from './apiErrors';
import { WORK_COPY } from './workPagesCopy';

/**
 * Why a request did not give an answer.
 * @example
 * const kind = 'timeout';
 */
export type WorkApiErrorKind = 'offline' | 'timeout' | 'http' | 'aborted';

/**
 * Failure of a work API request.
 * @example
 * // if (error instanceof WorkApiError && error.kind === 'offline') { … }
 */
export class WorkApiError extends Error {
  readonly kind: WorkApiErrorKind;
  readonly status: number | null;
  readonly body: unknown;

  /**
   * Failure of a request.
   * @param kind - Failure class
   * @param message - Plain message
   * @param status - HTTP status, when the service answered
   * @param body - Parsed error body, when the service answered
   */
  constructor(
    kind: WorkApiErrorKind,
    message: string,
    status: number | null = null,
    body: unknown = null,
  ) {
    super(message);
    this.name = 'WorkApiError';
    this.kind = kind;
    this.status = status;
    this.body = body;
  }

  /** Short code for the offline panel: `HTTP 503`, `TIMEOUT`, `NETWORK_ERROR`. */
  get code(): string {
    if (this.status !== null) {
      return `HTTP ${this.status}`;
    }
    return this.kind === 'timeout' ? 'TIMEOUT' : 'NETWORK_ERROR';
  }
}

/** HTTP statuses that mean the service is down rather than the request is wrong. */
const UNAVAILABLE = new Set([502, 503, 504]);

/** Request timeouts in milliseconds. */
export const WORK_TIMEOUTS = {
  decode: 20_000,
  lint: 20_000,
  convert: 45_000,
  validate: 60_000,
} as const;

/**
 * Plain message for a refused request: rate limit, size limit and server
 * errors get fixed words; other refusals keep the service's own text.
 * @param status - HTTP status
 * @param body - Parsed error body
 * @example
 * // refusalText(429, null); // 'Too many requests. Wait a minute, then convert again.'
 */
export function refusalText(status: number, body: unknown): string {
  if (status === 429) {
    return WORK_COPY.tooManyRequests;
  }
  if (status === 413) {
    return WORK_COPY.requestTooLarge;
  }
  if (status >= 500) {
    return WORK_COPY.serviceError;
  }
  return apiErrorMessage(body, WORK_COPY.requestRefused);
}

/**
 * Join an outer cancel signal with a timeout.
 * @param outer - Operator cancel signal
 * @param timeoutMs - Timeout
 * @returns Combined signal and a flag reader for the timeout
 * @example
 * // linkedSignal(undefined, 1000);
 */
export function linkedSignal(
  outer: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; timedOut: () => boolean; dispose: () => void } {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (outer?.aborted) {
    controller.abort();
  }
  outer?.addEventListener('abort', onAbort);
  return {
    signal: controller.signal,
    timedOut: () => expired,
    dispose: () => {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    },
  };
}

/**
 * Turn a fetch rejection into a {@link WorkApiError}.
 * @param error - Rejection reason
 * @param timedOut - Whether the timeout fired
 * @example
 * // classifyFetchError(new TypeError('x'), false).kind; // 'offline'
 */
export function classifyFetchError(error: unknown, timedOut: boolean): WorkApiError {
  if (error instanceof WorkApiError) {
    return error;
  }
  if (timedOut) {
    return new WorkApiError('timeout', 'The conversion service did not answer in time');
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new WorkApiError('aborted', 'Cancelled');
  }
  return new WorkApiError('offline', "Can't reach the conversion service");
}

/**
 * POST JSON and read JSON; throws {@link WorkApiError}.
 * @param path - API path under `/api/v1`
 * @param body - Request body
 * @param options.signal - Cancel signal
 * @param options.timeoutMs - Timeout
 * @example
 * // await postJson('/lint-tac', { tac: 'METAR TTPP=', product: 'METAR' }, { timeoutMs: 1000 });
 */
export async function postJson<T>(
  path: string,
  body: object,
  options: {
    signal?: AbortSignal;
    timeoutMs: number;
    token?: string;
  },
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new WorkApiError('offline', "Can't reach the conversion service");
  }
  const link = linkedSignal(options.signal, options.timeoutMs);
  let response: Response;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    response = await fetch(apiUrl(path), {
      method: 'POST',
      body: JSON.stringify(body),
      headers: productApiHeaders(headers),
      signal: link.signal,
    });
  } catch (error) {
    throw classifyFetchError(error, link.timedOut());
  } finally {
    link.dispose();
  }
  return readAnswer<T>(response);
}

/**
 * Read a service answer: a JSON object on success, else a
 * {@link WorkApiError} with plain words.
 * @example
 * // await readAnswer(new Response('{}'));
 */
export async function readAnswer<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) {
    // Every answer the flow reads is a JSON object (ADV-FE-06).
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new WorkApiError('http', WORK_COPY.unreadableAnswer, response.status);
    }
    return body as T;
  }
  const down = UNAVAILABLE.has(response.status);
  throw new WorkApiError(
    down ? 'offline' : 'http',
    down
      ? apiErrorMessage(body, `HTTP ${response.status}`)
      : refusalText(response.status, body),
    response.status,
    body,
  );
}
