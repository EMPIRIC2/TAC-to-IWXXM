/**
 * Field that shows a place of the report, so Fix can open it.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import type { StopPoint } from '@/models/workReport';
import { parseTac } from './parse';
import type { FormReportType } from './types';
import { fieldOf, pathOf } from './types';

/** Fields that a missing group belongs to, by the code of the service. */
const MISSING: Record<string, string> = {
  MISSING_CCCC: 'station',
  MISSING_OBS_TIME: 'time',
  MISSING_WIND: 'wind',
  MISSING_VISIBILITY: 'vis',
  MISSING_TEMP_DEWPOINT: 'temp',
  MISSING_QNH: 'qnh',
  MISSING_OBS_OR_FCST: 'stat',
  MISSING_ISSUE_TIME: 'time',
  MISSING_SEQUENCE: 'seq',
  MISSING_FIR_OR_CTA: 'fir',
  MISSING_VA_VOLCANO: 'volcano',
  MISSING_TC_IDENTITY: 'cname',
  MISSING_DTG: 'DTG',
  MISSING_VAAC: 'VAAC',
  MISSING_VOLCANO: 'VOLCANO',
  MISSING_VONA_VOLCANO: 'VOLCANO',
  MISSING_SVO: 'SVO',
  MISSING_SWXC: 'SWXC',
  MISSING_TC: 'TC',
  MISSING_MAX_WIND: 'MAX WIND',
};
const VALIDITY: Partial<Record<FormReportType, string>> = {
  TAF: 'valid',
  SIGMET: 'sval',
  AIRMET: 'sval',
};
const WORDS = new Set(['type', 'COR', 'AMD', 'AUTO', 'NIL', 'CB', '']);

/**
 * Field to open for the place where a convert stopped, or null when no field
 * holds that place.
 * @param type - Report type
 * @param tac - Report as it was sent
 * @param stop - Place and code
 * @example
 * // fieldAt('METAR', 'METAR TTPP 241200Z FEW01=', { code: null, start: 19 }); // 'cloud#0'
 */
export function fieldAt(
  type: FormReportType,
  tac: string,
  stop: Pick<StopPoint, 'code' | 'start'>,
): string | null {
  const form = parseTac(type, tac);
  const missing =
    stop.code === 'MISSING_VALIDITY' ? VALIDITY[type] : MISSING[stop.code ?? ''];
  if (missing && !fieldOf(form, missing)) {
    return missing;
  }
  const field = form.fields.find(
    ({ id, groupStart, groupEnd }) =>
      !WORDS.has(pathOf(id).name) && stop.start >= groupStart && stop.start < groupEnd,
  );
  return field?.id ?? null;
}
