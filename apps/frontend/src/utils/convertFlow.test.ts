/**
 * Convert flow: three steps, where-it-stopped, groups with IWXXM elements,
 * offsets, and the separate Validate step.
 * [Corpus: fr FR-085 FR-086 FR-087] [Corpus: tests TC-UIR-213]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VALIDATION_NOT_RUN } from '@/models/workReport';
import {
  BAD_METAR,
  BAD_ROUTES,
  GOOD_METAR,
  WORK_FIXTURES,
  installWorkApi,
  sentBody,
} from '@/test/workApiFake';
import {
  checkState,
  convertOutcome,
  convertReport,
  inputProblem,
  mergeGroups,
  reportSpanMappers,
  refusedFields,
  spanMapper,
  stepsDone,
  toNotes,
  toStop,
  validateReport,
  withResiduals,
  type ConvertJob,
} from './convertFlow';
import { WorkApiError } from './workApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

const job = (tac: string): ConvertJob => ({
  tac,
  product: 'METAR',
  keepRemarks: true,
});

describe('convertReport', () => {
  it('sends a report that is wrapped over lines as one line', async () => {
    const fetchMock = installWorkApi();
    await convertReport(job(GOOD_METAR.replace(' 9999', '\n9999')), {});
    expect(sentBody(fetchMock, 2).tac).toBe(GOOD_METAR);
  });

  it('makes a failed report of a refused request, and only of that', () => {
    const refused = new WorkApiError('http', 'Not a report', 422);
    expect(refusedFields(job(GOOD_METAR), refused)).toMatchObject({
      outcome: 'failed',
      xml: null,
      failure: 'Not a report',
    });
    const busy = new WorkApiError('http', 'Too many', 429);
    expect(refusedFields(job(GOOD_METAR), busy)).toBeNull();
    const lost = new WorkApiError('offline', 'No connection');
    expect(refusedFields(job(GOOD_METAR), lost)).toBeNull();
    expect(refusedFields(job(GOOD_METAR), new Error('x'))).toBeNull();
  });

  it('runs decode, syntax and convert in order and fills a converted report', async () => {
    const fetchMock = installWorkApi();
    const fields = await convertReport(job(GOOD_METAR), {});
    expect(fetchMock.mock.calls.map(([url]) => String(url).split('/').at(-1))).toEqual([
      'decode-tac',
      'lint-tac',
      'convert',
    ]);
    expect(fields.outcome).toBe('converted');
    expect(fields.product).toBe('METAR');
    expect(fields.xml).toContain('<iwxxm:METAR');
    expect(fields.notes.map((n) => n.code)).toEqual(['NOSIG_PRESENT']);
    expect(fields.groups.find((g) => g.tac === '09012KT')?.element).toBe('surfaceWind');
    expect(fields.complete).toBe(true);
    const body = { tac: GOOD_METAR, product: 'METAR' };
    expect(sentBody(fetchMock, 0)).toEqual(body);
    expect(sentBody(fetchMock, 1)).toEqual(body);
    expect(sentBody(fetchMock, 2)).toEqual({ ...body, keep_remarks: true });
    expect(fetchMock.mock.calls[0]![1]!.headers).toMatchObject({
      'Content-Type': 'application/json',
    });
  });

  it('fails with where it stopped', async () => {
    installWorkApi(BAD_ROUTES);
    const fields = await convertReport(job(BAD_METAR), {});
    expect(fields.outcome).toBe('failed');
    expect(fields.xml).toBeNull();
    expect(fields.stop).toMatchObject({
      groupIndex: 3,
      groupCount: 8,
      groupRole: 'observation time',
      token: '1118Z',
    });
    expect(BAD_METAR.slice(fields.stop!.start, fields.stop!.end)).toBe('1118Z');
    expect(fields.failure).toBeNull();
    expect(fields.notes.map((n) => n.code)).toEqual([
      'MISSING_OBS_TIME',
      'FIRST_GROUPS_FORMAT',
      'DIRECTIONAL_VISIBILITY_FORMAT',
      'PARTIAL_DECODE',
      'TRANSLATION_FAILED',
    ]);
  });
});

describe('convertOutcome', () => {
  const good = WORK_FIXTURES.convertGood.reports[0]!;
  const bad = WORK_FIXTURES.convertBad.reports[0]!;
  const answer = (reports: unknown[], ok = false) =>
    ({ ok, reports }) as Parameters<typeof convertOutcome>[1];

  it('gives the reason of a failed report without a stop point', () => {
    const failed = { ...bad, iwxxm: null, stopped_at: null };
    expect(convertOutcome(BAD_METAR, answer([failed]))).toMatchObject({
      stop: null,
      xml: null,
      complete: false,
      failure: 'METAR missing observation time ddhhmmZ - A3-2 #3',
    });
    expect(
      convertOutcome(BAD_METAR, answer([{ ...failed, issues: [] }])).failure,
    ).toBeNull();
  });

  it('is not complete with part of the TAC lost, or with more than one report', () => {
    const one = convertOutcome(
      GOOD_METAR,
      answer([{ ...good, complete: false }], true),
    );
    expect([one.xml, one.complete]).toEqual([good.iwxxm, false]);
    const two = convertOutcome(
      `${GOOD_METAR}\n${GOOD_METAR}`,
      answer([good, good], true),
    );
    expect([two.xml, two.complete]).toEqual([good.iwxxm, false]);
  });

  it('stops at the failing report of a bulletin, counted in the whole text', () => {
    const text = `${GOOD_METAR}\n\n${BAD_METAR}`;
    const outcome = convertOutcome(text, answer([good, bad]));
    expect(outcome.xml).toBeNull();
    expect(text.slice(outcome.stop!.start, outcome.stop!.end)).toBe('1118Z');
    expect(outcome.stop!.start).toBeGreaterThan(GOOD_METAR.length);
  });

  it('has no document for an answer without reports', () => {
    expect(convertOutcome('', answer([], true))).toEqual({
      stop: null,
      failure: null,
      issues: [],
      xml: null,
      complete: false,
    });
  });
});

describe('offsets', () => {
  it('maps code-point offsets past emoji and line breaks (ADV-FE-05)', () => {
    const tac = 'METAR TTPP 111800Z\n09012KT 😀😀 9999 FEW022 31/24 QXXXX=';
    const span = spanMapper(tac);
    const cut = (start: number, end: number) => {
      const at = span({ start, end });
      return tac.slice(at.start, at.end);
    };
    // The API counts each emoji as one character.
    const wireStart = Array.from(tac).length - 'QXXXX='.length;
    expect(cut(wireStart, wireStart + 6)).toBe('QXXXX=');
    expect(cut(30, 34)).toBe('9999');
    expect(cut(19, 26)).toBe('09012KT');
    const none = { start: null, end: null, code: 'A' };
    expect(span(none)).toBe(none);
  });

  it('finds each report of the answer in the page text', () => {
    const page = '  TAF TTPP 😀\r\n   TEMPO SHRA=\nTAF TBPB BECMG=';
    const reports = ['TAF TTPP 😀 TEMPO SHRA=', 'TAF TBPB BECMG='];
    const spans = reportSpanMappers(page, reports);
    const cut = (report: number, word: string) => {
      const before = reports[report]!.split(word)[0]!;
      const start = Array.from(before).length;
      const at = spans[report]!({ start, end: start + Array.from(word).length });
      return page.slice(at.start, at.end);
    };
    expect(cut(0, 'TEMPO')).toBe('TEMPO');
    expect(cut(0, '😀')).toBe('😀');
    expect(cut(0, 'TAF')).toBe('TAF');
    expect(cut(1, 'BECMG=')).toBe('BECMG=');
    // A report the page text does not hold keeps its spans inside the text.
    const [lost] = reportSpanMappers('AB', ['WXYZ']);
    expect(lost!({ start: 3, end: 4 })).toEqual({ start: 2, end: 2 });
  });
});

describe('notes, groups and stop', () => {
  it('keeps lint spans, adds convert-only findings once', () => {
    const issue = (patch: object) =>
      ({
        severity: 'warning',
        hint: null,
        step: 'convert',
        start: null,
        end: null,
        ...patch,
      }) as Parameters<typeof toNotes>[0][number];
    const notes = toNotes(
      [
        issue({ code: 'A', message: 'a', step: 'lint', start: 1, end: 2 }),
        issue({ code: 'B', message: 'b', step: 'decode', severity: 'info' }),
      ],
      [
        issue({ code: 'A2', message: 'other lint', step: 'lint' }),
        issue({ code: 'B', message: 'b', step: 'decode' }),
        issue({ code: 'C', message: 'c', severity: 'error', start: 3, end: 4 }),
        issue({ code: 'C', message: 'c', severity: 'error', start: 5, end: 6 }),
      ],
    );
    expect(notes).toEqual([
      { code: 'A', message: 'a', level: 'warning', start: 1, end: 2 },
      { code: 'B', message: 'b', level: 'info' },
      { code: 'C', message: 'c', level: 'error', start: 3, end: 4 },
    ]);
  });

  it('joins neighbours that write the same element and drops the terminator', () => {
    const tac = 'MOV NNE 20KT=';
    const groups = mergeGroups(tac, [
      {
        start: 0,
        end: 3,
        code: 'MOV',
        explanation: 'Moving',
        iwxxm_element: 'directionOfMotion',
        iwxxm_fragment: '<d/>',
      },
      {
        start: 4,
        end: 7,
        code: 'NNE',
        explanation: 'North-northeast',
        iwxxm_element: 'directionOfMotion',
      },
      {
        start: 8,
        end: 12,
        code: '20KT',
        explanation: 'Speed',
        iwxxm_element: 'speedOfMotion',
      },
      { start: 12, end: 13, code: '=', explanation: 'Report terminator' },
      { start: 0, end: 1, code: 'X', explanation: 'Speed' },
    ]);
    expect(groups.map((g) => g.tac)).toEqual(['MOV NNE', '20KT', 'X']);
    expect(groups[0]!.words).toBe('Moving; North-northeast');
    expect(groups[0]!.fragment).toBe('<d/>');
    expect(groups[2]!.element).toBeNull();
    const repeat = mergeGroups('A A', [
      { start: 0, end: 1, code: 'A', explanation: 'same', iwxxm_element: 'e' },
      { start: 2, end: 3, code: 'A', explanation: 'same', iwxxm_element: 'e' },
    ]);
    expect(repeat[0]!.words).toBe('same');
  });

  it('adds undecoded groups in report order', () => {
    const groups = withResiduals(
      [
        {
          id: 1,
          start: 0,
          end: 5,
          tac: 'METAR',
          words: 'w',
          element: null,
          fragment: null,
        },
      ],
      [
        { start: 6, end: 9, text: 'XYZ' },
        { start: 9, end: 10, text: ' ' },
      ],
    );
    expect(groups.map((g) => [g.id, g.tac, g.undecoded ?? false])).toEqual([
      [1, 'METAR', false],
      [2, 'XYZ', true],
    ]);
  });

  it('turns the API stop point into page form', () => {
    expect(toStop(null)).toBeNull();
    expect(toStop(undefined)).toBeNull();
    expect(
      toStop({ ...WORK_FIXTURES.convertBad.reports[0]!.stopped_at, code: undefined })
        ?.code,
    ).toBeNull();
  });
});

describe('input', () => {
  it('checks the text and the number of reports', () => {
    expect(inputProblem('', 1)).toBe('Paste or type a report first.');
    expect(inputProblem('x'.repeat(100_001), 1)).toMatch(/longer than 100,000/);
    expect(inputProblem('METAR', 1)).toBeNull();
    expect(inputProblem('METAR', 201)).toMatch(/up to 200 reports/);
    expect(inputProblem('METAR', 200)).toBeNull();
  });
});

describe('validate', () => {
  it('passes, and reads the main values of the document', async () => {
    const fetchMock = installWorkApi();
    const xml = '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2023-1"/>';
    const result = await validateReport(xml, {});
    expect(sentBody(fetchMock, 0)).toEqual({ iwxxm: xml, iwxxm_version: '2023-1' });
    expect(result).toMatchObject({
      state: 'passed',
      xsd: 'passed',
      schematron: 'passed',
      messages: [],
      unchecked: 0,
    });
    expect(result.decoded[1]).toEqual({
      id: 2,
      start: 0,
      end: 0,
      tac: 'TTPP',
      words: 'Aerodrome',
      element: null,
      fragment: null,
    });
  });

  it('fails when a check fails, and reads the error messages', async () => {
    installWorkApi({ validate: { body: WORK_FIXTURES.validateBad } });
    const result = await validateReport('<x/>', { token: 't' });
    expect(result).toMatchObject({
      state: 'failed',
      xsd: 'failed',
      schematron: 'passed',
      messages: [WORK_FIXTURES.validateBad.issues[0]!.message],
    });
  });

  it('keeps a skipped check as skipped in a document that passed, else to do', () => {
    const steps = {
      ...WORK_FIXTURES.validateGood.steps,
      schematron: 'skipped',
    } as const;
    const wire = (ok: boolean) =>
      ({ ok, steps }) as unknown as Parameters<typeof checkState>[0];
    expect(checkState(wire(true), 'schematron')).toBe('skipped');
    expect(checkState(wire(false), 'schematron')).toBe('todo');
    expect(checkState(wire(false), 'xsd')).toBe('passed');
  });

  it('counts steps done', () => {
    expect(stepsDone({ outcome: 'failed', validation: VALIDATION_NOT_RUN })).toBe(2);
    expect(stepsDone({ outcome: 'converted', validation: VALIDATION_NOT_RUN })).toBe(3);
    expect(
      stepsDone({
        outcome: 'converted',
        validation: {
          state: 'passed',
          xsd: 'passed',
          schematron: 'skipped',
          messages: [],
        },
      }),
    ).toBe(5);
  });
});
