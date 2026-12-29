/**
 * Fake API for the Convert, Results and History tests: answers recorded from
 * the real local API (src/test/fixtures/work), routed by path.
 * [Corpus: tests TC-UIR-210]
 */
import { vi } from 'vitest';

import convertBad from './fixtures/work/convert-bad.json';
import convertGood from './fixtures/work/convert-good.json';
import decodeBad from './fixtures/work/decode-bad.json';
import decodeGood from './fixtures/work/decode-good.json';
import lintBad from './fixtures/work/lint-bad.json';
import lintGood from './fixtures/work/lint-good.json';
import validateBad from './fixtures/work/validate-bad.json';
import validateGood from './fixtures/work/validate-good.json';

/** Recorded answers. */
export const WORK_FIXTURES = {
  convertBad,
  convertGood,
  decodeBad,
  decodeGood,
  lintBad,
  lintGood,
  validateBad,
  validateGood,
} as const;

export const GOOD_METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';
export const BAD_METAR = 'METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013=';

/**
 * One route answer: JSON body and status, or a thrown error.
 * @example
 * const answer = { status: 422, body: { code: 'not_tac', message: 'Bad report' } };
 */
export type FakeAnswer =
  | { status?: number; body: unknown }
  | Error
  | ((init?: RequestInit) => Promise<Response>);

/**
 * Routes by API path suffix.
 * @example
 * const routes = { lint: { body: { issues: [] } } };
 */
export type FakeRoutes = Partial<
  Record<'decode' | 'lint' | 'convert' | 'validate', FakeAnswer>
>;

/**
 * Build a JSON response.
 * @example
 * // jsonResponse({ code: 'not_found', message: 'Not found' }, 404);
 */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Path suffix of each route. */
const PATHS: Record<keyof FakeRoutes, string> = {
  decode: '/decode-tac',
  lint: '/lint-tac',
  convert: '/convert',
  validate: '/validate',
};

/**
 * Install a fetch that answers the four work routes.
 * @param routes - Answers; a good METAR by default
 * @returns The fetch mock
 * @example
 * // installWorkApi({ lint: new Error('offline') });
 */
export function installWorkApi(routes: FakeRoutes = {}) {
  const answers: Required<FakeRoutes> = {
    decode: { body: decodeGood },
    lint: { body: lintGood },
    convert: { body: convertGood },
    validate: { body: validateGood },
    ...routes,
  };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const key = (Object.keys(PATHS) as Array<keyof FakeRoutes>).find((name) =>
      url.endsWith(PATHS[name]),
    );
    if (!key) {
      return jsonResponse({ code: 'not_found', message: 'not faked' }, 404);
    }
    if (init?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const answer = answers[key];
    if (answer instanceof Error) {
      throw answer;
    }
    if (typeof answer === 'function') {
      return answer(init);
    }
    return jsonResponse(answer.body, answer.status ?? 200);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/**
 * JSON body of one recorded call.
 * @param fetchMock - Mock from {@link installWorkApi}
 * @param index - Call number, from 0
 * @example
 * // sentBody(fetchMock, 0); // { tac: 'METAR …', product: 'METAR' }
 */
export function sentBody(
  fetchMock: { mock: { calls: unknown[][] } },
  index: number,
): Record<string, unknown> {
  const init = fetchMock.mock.calls[index]![1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

/** The failing METAR answers. */
export const BAD_ROUTES: FakeRoutes = {
  decode: { body: decodeBad },
  lint: { body: lintBad },
  convert: { body: convertBad },
};
