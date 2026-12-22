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
import validateGood from './fixtures/work/validate-good.json';

/** Recorded answers. */
export const WORK_FIXTURES = {
  convertBad,
  convertGood,
  decodeBad,
  decodeGood,
  lintBad,
  lintGood,
  validateGood,
} as const;

export const GOOD_METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';
export const BAD_METAR = 'METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013=';

/**
 * One route answer: JSON body and status, or a thrown error.
 * @example
 * const answer = { status: 400, body: { detail: 'Bad report' } };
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
 * // jsonResponse({ detail: 'Not found' }, 404);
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
      return jsonResponse({ detail: 'not faked' }, 404);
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

/** The failing METAR answers. */
export const BAD_ROUTES: FakeRoutes = {
  decode: { body: decodeBad },
  lint: { body: lintBad },
  convert: { body: convertBad },
};
