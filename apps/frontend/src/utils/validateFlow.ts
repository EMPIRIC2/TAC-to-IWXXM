/**
 * The Validate step after Convert: XSD and Schematron, the layers the server
 * skipped, and the readable decode rows of an IWXXM document.
 * [Corpus: fr FR-085 FR-087] [Corpus: api §validate]
 */
import type { components } from '@/generated/openapi';
import type {
  DecodedGroup,
  StepState,
  ValidationResult,
  WorkReport,
} from '@/models/workReport';
import { WORK_TIMEOUTS, formOf, postForm } from './workApi';

type ValidateWire = components['schemas']['ValidateResponse'];

/** Package findings that say a validation layer did not run on this server. */
const SKIP_CODES: Record<'xsd' | 'schematron', string[]> = {
  xsd: ['SCHEMA_IMPORT_WARNING', 'XSD_SKIPPED'],
  schematron: ['SCHEMATRON_SKIPPED'],
};

/** Package finding for one Schematron rule the server could not evaluate. */
const UNCHECKED_RULE_CODE = 'SCHEMATRON_XPATH_UNSUPPORTED';

/**
 * State of one validation layer.
 * @example
 * // layerState(wire, 'XML_SCHEMA', 'xsd');
 */
export function layerState(
  wire: ValidateWire,
  layer: string,
  kind: 'xsd' | 'schematron',
): StepState {
  if ((wire.layers_failed ?? []).includes(layer)) {
    return 'failed';
  }
  const skipped = (wire.package_issues ?? []).some((issue) =>
    SKIP_CODES[kind].includes(issue.code ?? ''),
  );
  if (skipped) {
    return 'skipped';
  }
  return (wire.layers_passed ?? []).includes(layer) ? 'passed' : 'todo';
}

/**
 * Run XSD and Schematron on a converted report.
 * @example
 * // await validateReport('<x/>', 'METAR', {});
 */
export async function validateReport(
  xml: string,
  product: string,
  call: { signal?: AbortSignal; token?: string },
): Promise<ValidationResult & { decoded: DecodedGroup[] }> {
  const wire = await postForm<ValidateWire>(
    '/validate',
    formOf({ xml_content: xml, product, stop_on_error: 'false', layers: 'ALL' }),
    { signal: call.signal, token: call.token, timeoutMs: WORK_TIMEOUTS.validate },
  );
  const xsd = layerState(wire, 'XML_SCHEMA', 'xsd');
  const schematron = layerState(wire, 'SCHEMATRON', 'schematron');
  const failed = !wire.is_valid || xsd === 'failed' || schematron === 'failed';
  return {
    state: failed ? 'failed' : 'passed',
    xsd,
    schematron,
    // XSD and Schematron findings arrive as package issues; without them a
    // rejected file would show no reason.
    messages: [
      ...(wire.issues ?? []).map((issue) => issue.message),
      ...(wire.package_issues ?? [])
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.message),
    ],
    unchecked: (wire.package_issues ?? []).filter(
      (issue) => issue.code === UNCHECKED_RULE_CODE,
    ).length,
    decoded: (wire.segments ?? []).map((seg, index) => ({
      id: index + 1,
      start: 0,
      end: 0,
      tac: seg.code,
      words: seg.explanation,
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
