/**
 * Reader and writer of each report type.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { hazardGrammar } from './hazardGrammar';
import { labelGrammar } from './labelGrammar';
import { lineGrammar } from './lineGrammar';
import type { FormReportType, ReportGrammar, TacField, TacForm, TacPin } from './types';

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

/** Text after the report, which the form of one report does not show. */
function textAfter(tac: string, read: string): TacField[] {
  const close = tac.indexOf('=') + 1;
  const start = close + read.slice(close).search(/\S/);
  if (close === 0 || start < close) {
    return [];
  }
  const end = read.trimEnd().length;
  const text = read.slice(start, end);
  return [{ id: '', start, end, groupStart: start, groupEnd: end, text }];
}

/**
 * Read a report as fields. Small letters are read as capital letters, one for
 * one, so each place is a place in the text as typed.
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
  const capitals = tac.replace(/[a-z]+/g, (letters) => letters.toUpperCase());
  const { fields, other } = grammarOf(type).read(capitals, pins);
  return { tac, fields, other: [...other, ...textAfter(tac, capitals)] };
}
