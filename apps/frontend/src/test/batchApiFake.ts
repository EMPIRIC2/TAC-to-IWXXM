/**
 * Fake service for runs with several reports: each answer depends on the text
 * that was sent, with the codes and messages of the real service.
 * [Corpus: tests TC-UFB-076]
 */
import { installFormApi } from './formApiFake';
import { jsonResponse, WORK_FIXTURES, type FakeRoutes } from './workApiFake';

/** Good reports, and one with a wrong cloud group. */
export const TTPP = 'METAR TTPP 241200Z 10012KT 9999 FEW020 31/24 Q1013=';
export const TBPB = TTPP.replace('TTPP', 'TBPB');
export const TKPK = TTPP.replace('TTPP', 'TKPK');
export const BAD_CLOUD = TBPB.replace('FEW020', 'FEW01');
/** SIGMET with a hazard that the service does not write as a whole. */
export const SIGMET_XX =
  'TTZP SIGMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR XX TS OBS AT 1155Z WI N1200 W06000 - N1300 W05900 - N1100 W05800 - N1200 W06000 TOP FL450 MOV W 10KT NC=';

const good = WORK_FIXTURES.convertGood.reports[0];

/** Place of a word in the text. */
function placeOf(tac: string, word: string) {
  const start = tac.indexOf(word);
  return { start, end: start + word.length };
}

/** Convert answer for one text. */
function convertAnswer(tac: string) {
  const finding = (code: string, severity: string, word: string) => ({
    code,
    severity,
    message: `${word} is not written to the file.`,
    hint: null,
    step: 'convert',
    ...placeOf(tac, word),
  });
  const base = { ...good, tac, issues: [] };
  if (tac.includes('FEW01 ')) {
    const stop = {
      ...WORK_FIXTURES.convertBad.reports[0]?.stopped_at,
      code: 'INVALID_CLOUD_TOKEN',
      message: 'Cloud base needs 3 digits.',
      token: 'FEW01',
      fix_hint: 'Write the height as three digits.',
      ...placeOf(tac, 'FEW01'),
    };
    return { ...base, ok: false, iwxxm: null, complete: false, stopped_at: stop };
  }
  if (tac.includes('XXX TURB')) {
    const issues = [finding('TRANSLATION_FAILED', 'warning', 'XXX TURB')];
    return { ...base, complete: false, issues };
  }
  if (tac.includes(' XX ')) {
    const issues = [finding('TAC_TEXT_LEFT_OUT', 'warning', 'XX')];
    return { ...base, complete: false, issues };
  }
  return base;
}

/**
 * Install the service.
 * @param routes - Answers to use instead
 * @example
 * // const fetchMock = installBatchApi();
 */
export function installBatchApi(routes: FakeRoutes = {}) {
  return installFormApi({
    convert: async (init) => {
      const { tac } = JSON.parse(String(init?.body)) as { tac: string };
      const report = convertAnswer(tac);
      return jsonResponse({ ok: report.ok, reports: [report] });
    },
    ...routes,
  });
}

/**
 * Path and text of each call, without the checks of the form.
 * @param fetchMock - Mock from {@link installBatchApi}
 * @example
 * // callsOf(fetchMock); // ['/decode-tac METAR TTPP …', …]
 */
export function callsOf(fetchMock: { mock: { calls: unknown[][] } }): string[] {
  return fetchMock.mock.calls.map(([url, init]) => {
    const body = JSON.parse(String((init as RequestInit).body)) as Record<
      string,
      string
    >;
    const path = String(url).split('/').at(-1) as string;
    return `${path} ${/(TTPP|TBPB|TKPK)/.exec(body.tac ?? '')?.[0] ?? ''}`.trim();
  });
}
