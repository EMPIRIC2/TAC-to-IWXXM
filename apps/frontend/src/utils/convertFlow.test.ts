/**
 * Convert flow: three steps, where-it-stopped, groups with IWXXM elements,
 * line-break offsets, and the separate Validate step.
 * [Corpus: fr FR-085 FR-086 FR-087] [Corpus: tests TC-UIR-213]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_CONVERT_OPTIONS, VALIDATION_NOT_RUN } from '@/models/workReport';
import {
  BAD_METAR,
  BAD_ROUTES,
  GOOD_METAR,
  WORK_FIXTURES,
  installWorkApi,
} from '@/test/workApiFake';
import {
  convertOutcome,
  convertReport,
  convertedFields,
  inputProblem,
  layerState,
  mergeGroups,
  noteLevel,
  resolveProduct,
  spanMapper,
  splitReports,
  stepsDone,
  storedLibraryFields,
  toNotes,
  toStop,
  validateReport,
  wireLists,
  wireOffsets,
  withResiduals,
} from './convertFlow';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('convertReport', () => {
  it('runs decode, syntax and convert in order and fills a converted report', async () => {
    const fetchMock = installWorkApi();
    const steps: string[] = [];
    const fields = await convertReport(GOOD_METAR, DEFAULT_CONVERT_OPTIONS, {
      onStep: (s) => steps.push(s),
    });
    expect(steps).toEqual(['decode', 'syntax', 'convert']);
    expect(fields.outcome).toBe('converted');
    expect(fields.product).toBe('METAR');
    expect(fields.xml).toContain('<iwxxm:METAR');
    expect(fields.notes.map((n) => n.code)).toEqual(['NOSIG_PRESENT']);
    expect(fields.groups.find((g) => g.tac === '09012KT')?.element).toBe('surfaceWind');
    expect(fields.semanticProfile).toBe('icao_2025');
    const convertForm = fetchMock.mock.calls[2]![1]!.body as FormData;
    expect(convertForm.get('include_national_remarks')).toBe('true');
    expect(convertForm.get('propagate_residuals_to_remarks')).toBe('true');
    expect(convertForm.has('conversion_library_id')).toBe(false);
    const decodeForm = fetchMock.mock.calls[0]![1]!.body as FormData;
    expect(decodeForm.get('include_iwxxm')).toBe('true');
  });

  it('fails with where it stopped, and sends Keep remarks off', async () => {
    const fetchMock = installWorkApi(BAD_ROUTES);
    const fields = await convertReport(
      BAD_METAR,
      { ...DEFAULT_CONVERT_OPTIONS, keepRemarks: false },
      {},
    );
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
    expect(
      (fetchMock.mock.calls[2]![1]!.body as FormData).get('include_national_remarks'),
    ).toBe('false');
    expect(
      (fetchMock.mock.calls[2]![1]!.body as FormData).get(
        'propagate_residuals_to_remarks',
      ),
    ).toBe('false');
  });

  it('reads a 400 All conversions failed answer', async () => {
    installWorkApi({
      convert: {
        status: 400,
        body: {
          detail: {
            message: 'All conversions failed',
            errors: ['parse error'],
            issues: [],
            total_errors: 1,
          },
        },
      },
    });
    const fields = await convertReport(GOOD_METAR, DEFAULT_CONVERT_OPTIONS, {});
    expect(fields.outcome).toBe('failed');
    expect(fields.stop).toBeNull();
    expect(fields.failure).toBe('parse error');
  });
});

describe('convertedFields edges', () => {
  const decoded = { product: 'METAR', summary: '', segments: [], residuals: [] };
  const lint = { ok: true, product: 'METAR', issues: [] };

  it('fails without XML, with the convert error as the reason', () => {
    const fields = convertedFields('X', 'METAR', decoded, lint, {
      results: [],
      errors: ['no report'],
      issues: [],
      total_processed: 1,
      successful: 0,
      failed: 1,
    });
    expect(fields.outcome).toBe('failed');
    expect(fields.failure).toBe('no report');
    expect(fields.semanticProfile).toBeNull();
  });

  it('reads a 400 detail without errors, issues or stop', () => {
    const outcome = convertOutcome(
      {
        total_processed: 0,
        successful: 0,
        failed: 0,
        detail: { message: 'All conversions failed' },
      },
      (x) => x,
    );
    expect(outcome).toMatchObject({
      stop: null,
      failure: 'All conversions failed',
      issues: [],
      xml: null,
    });
    const withStop = convertOutcome(
      {
        total_processed: 0,
        successful: 0,
        failed: 0,
        detail: { message: 'm', stopped_at: WORK_FIXTURES.convertBad.stopped_at },
      },
      (x) => x,
    );
    expect(withStop.stop?.token).toBe('1118Z');
  });

  it('reads a 200 answer without lists', () => {
    const outcome = convertOutcome(
      { total_processed: 0, successful: 0, failed: 0 },
      (x) => x,
    );
    expect(outcome).toMatchObject({ stop: null, failure: null, issues: [] });
    expect(
      wireLists({ product: 'X', summary: '' }, { ok: true, product: 'X' }),
    ).toEqual({
      segments: [],
      residuals: [],
      lintIssues: [],
    });
  });
});

describe('offsets', () => {
  it('maps CRLF form offsets back to the report text', () => {
    const tac = 'AB\nCD\nEF';
    const at = wireOffsets(tac);
    // Wire text: "AB\r\nCD\r\nEF"; "CD" starts at 4 on the wire, 3 in the report.
    expect(at(4)).toBe(3);
    expect(at(8)).toBe(6);
    expect(at(1)).toBe(1);
    const span = spanMapper(tac);
    expect(span({ start: 4, end: 6, code: 'CD' })).toEqual({
      start: 3,
      end: 5,
      code: 'CD',
    });
    expect(span({ start: null, end: null })).toEqual({ start: null, end: null });
  });

  it('maps code-point offsets past emoji and keeps CRLF text as typed (ADV-FE-05)', () => {
    const tac = 'METAR TTPP 111800Z 09012KT 😀😀 9999 FEW022 31/24 QXXXX=';
    const at = wireOffsets(tac);
    // The API counts each emoji as one character.
    const wireStart = Array.from(tac).length - 'QXXXX='.length;
    expect(tac.slice(at(wireStart), at(wireStart + 6))).toBe('QXXXX=');
    expect(tac.slice(at(30), at(34))).toBe('9999');
    const crlf = wireOffsets('A\r\nB');
    expect(crlf(3)).toBe(3);
    // Offsets past the end move on from the end of the text.
    expect(at(10_000)).toBe(tac.length + 10_000 - Array.from(tac).length);
    expect(wireOffsets('')(0)).toBe(0);
  });
});

describe('notes, groups and stop', () => {
  it('maps severities', () => {
    expect(noteLevel('critical')).toBe('error');
    expect(noteLevel('ERROR')).toBe('error');
    expect(noteLevel('warning')).toBe('warning');
    expect(noteLevel('info')).toBe('info');
    expect(noteLevel(undefined)).toBe('info');
  });

  it('keeps lint spans, adds convert-only findings once', () => {
    const notes = toNotes(
      [
        { severity: 'warning', code: 'A', message: 'a', start: 1, end: 2 },
        { severity: 'info', code: 'B', message: 'b' },
      ],
      [
        { source: 'lint', message: 'a', code: 'A', severity: 'warning' },
        { source: 'manual_input', message: 'c', code: null, severity: 'error' },
        { source: 'manual_input', message: 'c', code: null, severity: 'error' },
      ],
    );
    expect(notes).toEqual([
      { code: 'A', message: 'a', level: 'warning', start: 1, end: 2 },
      { code: 'B', message: 'b', level: 'info' },
      { code: 'CONVERT', message: 'c', level: 'error' },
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
      toStop({ ...WORK_FIXTURES.convertBad.stopped_at, code: undefined })?.code,
    ).toBeNull();
  });
});

describe('stored library ids', () => {
  it('sends the libraries saved in Preferences', async () => {
    const fetchMock = installWorkApi();
    const { writeWmoLibraryDefaultsSync, defaultWmoLibraryDefaultsSync } =
      await import('./wmoLibraryDefaultsSync');
    const sync = defaultWmoLibraryDefaultsSync();
    writeWmoLibraryDefaultsSync({
      ...sync,
      libraryIds: {
        ...sync.libraryIds,
        conversionLibraryId: 'LIB.CONVERSION.ICAO_2025',
      },
    });
    expect(storedLibraryFields().conversion_library_id).toBe(
      'LIB.CONVERSION.ICAO_2025',
    );
    await convertReport(GOOD_METAR, DEFAULT_CONVERT_OPTIONS, {});
    const form = fetchMock.mock.calls[2]![1]!.body as FormData;
    expect(form.get('conversion_library_id')).toBe('LIB.CONVERSION.ICAO_2025');
    expect(form.get('decoding_library_id')).toBeTruthy();
    localStorage.clear();
  });
});

describe('product, reports and input', () => {
  it('resolves the product and splits reports', () => {
    expect(resolveProduct('TAF TTPP 111700Z', 'auto')).toBe('TAF');
    expect(resolveProduct('anything', 'SIGMET')).toBe('SIGMET');
    expect(splitReports('  ', 'METAR', true)).toEqual([]);
    expect(splitReports('METAR A=\nMETAR B=', 'METAR', false)).toHaveLength(1);
    expect(splitReports('METAR A=\nMETAR B=', 'METAR', true)).toEqual([
      'METAR A=',
      'METAR B=',
    ]);
  });

  it('checks the input', () => {
    expect(inputProblem('')).toBe('Paste or type a report first.');
    expect(inputProblem('x'.repeat(100_001))).toMatch(/longer than 100,000/);
    expect(inputProblem('METAR')).toBeNull();
    const many = Array.from({ length: 201 }, (_, i) => `METAR TT${i} 111800Z=`).join(
      '\n',
    );
    expect(inputProblem(many, { product: 'METAR', multiple: true })).toMatch(
      /up to 200 reports/,
    );
    expect(inputProblem(many, { product: 'METAR', multiple: false })).toBeNull();
    const enough = Array.from({ length: 200 }, (_, i) => `METAR TT${i} 111800Z=`).join(
      '\n',
    );
    expect(inputProblem(enough, { product: 'auto', multiple: true })).toBeNull();
  });
});

describe('validate', () => {
  it('passes with layers skipped on this server', async () => {
    installWorkApi();
    const result = await validateReport('<x/>', 'METAR', {});
    expect(result).toEqual({
      state: 'passed',
      xsd: 'skipped',
      schematron: 'skipped',
      messages: [],
      unchecked: 0,
      decoded: [],
    });
  });

  it('fails when a layer fails, and reads issue messages', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: false,
          layers_passed: ['XML_WELLFORMED'],
          layers_failed: ['XML_SCHEMA'],
          issues: [{ message: 'element not allowed', layer: 'xsd', severity: 'error' }],
        },
      },
    });
    const result = await validateReport('<x/>', 'METAR', { token: 't' });
    expect(result).toEqual({
      state: 'failed',
      xsd: 'failed',
      schematron: 'todo',
      messages: ['element not allowed'],
      unchecked: 0,
      decoded: [],
    });
  });

  it('fails on a failed Schematron layer even when is_valid is true', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: true,
          layers_passed: ['XML_SCHEMA'],
          layers_failed: ['SCHEMATRON'],
        },
      },
    });
    const result = await validateReport('<x/>', 'TAF', {});
    expect(result).toEqual({
      state: 'failed',
      xsd: 'passed',
      schematron: 'failed',
      messages: [],
      unchecked: 0,
      decoded: [],
    });
  });

  it('TC-VAL-STRICT-009 counts the Schematron rules the server could not evaluate', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: true,
          layers_passed: ['XML_SCHEMA', 'SCHEMATRON'],
          package_issues: [
            { code: 'SCHEMATRON_XPATH_UNSUPPORTED', message: 'a' },
            { code: 'SCHEMATRON_XPATH_UNSUPPORTED', message: 'b' },
            { code: 'OTHER', message: 'c' },
          ],
        },
      },
    });
    const result = await validateReport('<x/>', 'METAR', {});
    expect(result).toMatchObject({
      state: 'passed',
      xsd: 'passed',
      schematron: 'passed',
      unchecked: 2,
    });
  });

  it('reads the decoded rows of an IWXXM document', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: true,
          layers_passed: [],
          segments: [{ start: 0, end: 0, code: 'TTPP', explanation: 'Aerodrome' }],
        },
      },
    });
    const result = await validateReport('<x/>', 'METAR', {});
    expect(result.decoded).toEqual([
      {
        id: 1,
        start: 0,
        end: 0,
        tac: 'TTPP',
        words: 'Aerodrome',
        element: null,
        fragment: null,
      },
    ]);
  });

  it('reads layer states with and without lists', () => {
    const wire = {
      is_valid: true,
      version: 'v',
      profile: 'p',
      layers_run: [],
      layers_passed: ['SCHEMATRON'],
      layers_failed: [],
      total_issues: 0,
      issues: [],
    };
    expect(layerState(wire as never, 'SCHEMATRON', 'schematron')).toBe('passed');
    expect(layerState({} as never, 'XML_SCHEMA', 'xsd')).toBe('todo');
    expect(
      layerState({ package_issues: [{ message: 'm' }] } as never, 'XML_SCHEMA', 'xsd'),
    ).toBe('todo');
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
