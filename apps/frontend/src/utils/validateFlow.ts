/**
 * The Validate step after Convert: XSD and Schematron, the checks the server
 * skipped, and the main values of an IWXXM document in plain words.
 * [Corpus: fr FR-085 FR-087] [Corpus: api §validate]
 */
import type { components } from '@/generated/openapi';
import type {
  DecodedGroup,
  StepState,
  ValidationResult,
  WorkReport,
} from '@/models/workReport';
import { iwxxmVersionOfXml } from './iwxxmVersions';
import { WORK_TIMEOUTS, postJson } from './workApi';

type ValidateWire = components['schemas']['ValidateResponse'];

/** Finding for one Schematron rule the server could not evaluate. */
const UNCHECKED_RULE_CODE = 'SCHEMATRON_XPATH_UNSUPPORTED';

/**
 * State of one check. A check the server skipped because the document failed
 * an earlier one is still to do.
 * @example
 * // checkState({ ok: true, steps, issues: [], values: [] }, 'xsd'); // 'passed'
 */
export function checkState(
  wire: Pick<ValidateWire, 'ok' | 'steps'>,
  check: 'xsd' | 'schematron',
): StepState {
  const result = wire.steps[check];
  return result === 'skipped' && !wire.ok ? 'todo' : result;
}

/**
 * Run XSD and Schematron on an IWXXM document, against its own version.
 * @example
 * // await validateReport('<x/>', {});
 */
export async function validateReport(
  xml: string,
  call: { signal?: AbortSignal; token?: string },
): Promise<ValidationResult & { decoded: DecodedGroup[] }> {
  const wire = await postJson<ValidateWire>(
    '/validate',
    { iwxxm: xml, iwxxm_version: iwxxmVersionOfXml(xml) },
    { signal: call.signal, token: call.token, timeoutMs: WORK_TIMEOUTS.validate },
  );
  return {
    state: wire.ok ? 'passed' : 'failed',
    xsd: checkState(wire, 'xsd'),
    schematron: checkState(wire, 'schematron'),
    messages: wire.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => issue.message),
    unchecked: wire.issues.filter((issue) => issue.code === UNCHECKED_RULE_CODE).length,
    decoded: wire.values.map((row, index) => ({
      id: index + 1,
      start: 0,
      end: 0,
      tac: row.value,
      words: row.explanation,
      element: null,
      fragment: null,
    })),
  };
}

/**
 * Steps done out of five, for tags and hints.
 * @example
 * // stepsDone(report);
 */
export function stepsDone(report: Pick<WorkReport, 'outcome' | 'validation'>): number {
  if (report.outcome === 'failed') {
    return 2;
  }
  const passed = [report.validation.xsd, report.validation.schematron].filter(
    (state) => state === 'passed' || state === 'skipped',
  );
  return 3 + passed.length;
}
