/**
 * Fake checks for the report form: the answer depends on the text that was
 * sent, with the messages and words of the real service.
 * [Corpus: tests TC-UFB-044]
 */
import { installWorkApi, jsonResponse, type FakeRoutes } from './workApiFake';

/** Groups that the fake reads, with the service's words. */
const WORDS: Record<string, string> = {
  TTPP: 'Station TTPP',
  EGLL: 'Station London Heathrow',
  '241200Z': 'Day 24 at 12:00 UTC',
  '10012KT': 'Wind from 100° at 12 kt',
  '9999': 'Visibility 10 km or more',
  FEW018: 'Few clouds at 1800 ft',
  FM242200: 'From day 24 at 22:00',
  '2414/2418': 'Day 24 14:00 to day 24 18:00',
};

/** Groups that the fake refuses. */
const FINDINGS: Record<string, { severity: string; code: string; message: string }> = {
  FEW01: {
    severity: 'error',
    code: 'INVALID_CLOUD',
    message: 'Cloud base needs 3 digits.',
  },
  XXXX: {
    severity: 'warning',
    code: 'VALUE_NOT_LISTED',
    message: 'XXXX is not a listed change.',
  },
  ZZZZ: { severity: 'warning', code: 'UNKNOWN_STATION', message: 'Station not known.' },
};

/** Place of each group of a table in the text. */
function placesOf<T>(tac: string, table: Record<string, T>) {
  return Array.from(tac.matchAll(/[^\s=]+/g))
    .filter((match) => match[0] in table)
    .map((match) => ({
      code: match[0],
      start: match.index,
      end: match.index + match[0].length,
      value: table[match[0]] as T,
    }));
}

/** Text of a request. */
function tacOf(init?: RequestInit): string {
  return (JSON.parse(String(init?.body)) as { tac: string }).tac;
}

/**
 * Install checks that read the text they get.
 * @param routes - Answers to use instead
 * @example
 * // const fetchMock = installFormApi({ lint: new TypeError('offline') });
 */
export function installFormApi(routes: FakeRoutes = {}) {
  return installWorkApi({
    lint: async (init) => {
      const issues = placesOf(tacOf(init), FINDINGS).map(({ start, end, value }) => ({
        ...value,
        hint: null,
        start,
        end,
      }));
      return jsonResponse({ ok: issues.length === 0, issues });
    },
    decode: async (init) => {
      const segments = placesOf(tacOf(init), WORDS).map(
        ({ code, start, end, value }) => ({
          code,
          explanation: value,
          start,
          end,
        }),
      );
      return jsonResponse({ segments, residuals: [], partial: false });
    },
    ...routes,
  });
}
