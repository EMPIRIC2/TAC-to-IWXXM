/**
 * Reader and writer of each report type.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { hazardGrammar } from './hazardGrammar';
import { labelGrammar } from './labelGrammar';
import { lineGrammar } from './lineGrammar';
import type { FormReportType, ReportGrammar, TacForm, TacPin } from './types';

const GRAMMARS: Record<FormReportType, ReportGrammar> = {
  METAR: lineGrammar('METAR'),
  SPECI: lineGrammar('SPECI'),
  TAF: lineGrammar('TAF'),
  SIGMET: hazardGrammar('SIGMET'),
  AIRMET: hazardGrammar('AIRMET'),
  VAA: labelGrammar('VAA'),
  TCA: labelGrammar('TCA'),
  SWXA: labelGrammar('SWXA'),
  VONA: labelGrammar('VONA'),
};

/**
 * How a report type is read and written.
 * @example
 * // grammarOf('VAA').title; // 'VA ADVISORY'
 */
export function grammarOf(type: FormReportType): ReportGrammar {
  return GRAMMARS[type];
}

/**
 * Read a report as fields.
 * @param type - Report type
 * @param tac - Report text
 * @param pins - Places that stay in their field
 * @example
 * // parseTac('METAR', 'METAR TTPP 241200Z 10012KT=').fields.length; // 4
 */
export function parseTac(
  type: FormReportType,
  tac: string,
  pins: TacPin[] = [],
): TacForm {
  return grammarOf(type).read(tac, pins);
}
