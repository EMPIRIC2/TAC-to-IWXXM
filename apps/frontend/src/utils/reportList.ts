/**
 * The reports of one text. The text stays the only copy: a report is a place
 * in it, and add, remove and change write the text again.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { formOf, startState } from './tacForm/actions';
import { detectReportType, withoutHeading } from './tacForm/detect';
import { fieldOf } from './tacForm/types';
import { detectTacProduct, TAC_PRODUCTS, type TacProduct } from './tacProduct';

/**
 * One report and its place in the text.
 * @example
 * // const slice: ReportSlice = { text: 'METAR TTPP=', start: 0, end: 11, type: 'METAR' };
 */
export interface ReportSlice {
  text: string;
  start: number;
  end: number;
  type: TacProduct;
}

const HEADING = '[A-Z]{4}\\d{2} [A-Z]{4} \\d{6}(?: [A-Z]{3})?\\s';
/** Start of a report on a new line: a heading, a type word, or station and time. */
const START = `(?:${HEADING}|(?:METAR|SPECI|TAF)\\b|[A-Z][A-Z0-9]{3} \\d{6}Z)`;
const BREAK = new RegExp(`=\\s*|\\n\\s*(?=${START})`, 'gi');
const LATER_HEADING = new RegExp(`^${HEADING}+`, 'i');
/** Lines above a report: a heading, a type word, or both. */
const NO_REPORT = new RegExp(
  `^\\s*(?:${HEADING}*)?(?:(?:METAR|SPECI|TAF)(?:\\s+(?:COR|AMD))?)?\\s*$`,
  'i',
);

/**
 * Whether reports of a type can stand together in one text.
 * @example
 * // canRepeat('SIGMET'); // false
 */
export function canRepeat(type: TacProduct): boolean {
  return type === 'METAR' || type === 'SPECI' || type === 'TAF';
}

/**
 * Type of a text: the type it names, else the chosen one.
 * @param text - Report text
 * @param chosen - Chosen type, or `auto`
 * @example
 * // typeOf('TAF TTPP', 'METAR'); // 'TAF'
 */
export function typeOf(text: string, chosen: string): TacProduct {
  const isType = (TAC_PRODUCTS as readonly string[]).includes(chosen);
  return (
    detectReportType(text) ??
    detectTacProduct(text, isType ? (chosen as TacProduct) : 'METAR')
  );
}

/** Places between the breaks; a heading or a type word goes with the next line. */
function placesOf(draft: string): { start: number; end: number }[] {
  const places: { start: number; end: number }[] = [];
  let start = 0;
  for (const found of draft.matchAll(BREAK)) {
    const isClosed = found[0].startsWith('=');
    const before = `${draft.slice(start, found.index)}\n`;
    if (!isClosed && NO_REPORT.test(before)) {
      continue;
    }
    places.push({ start, end: found.index + (isClosed ? 1 : 0) });
    start = found.index + found[0].length;
  }
  places.push({ start, end: draft.length });
  return places
    .map((place) => {
      const heading = LATER_HEADING.exec(draft.slice(place.start, place.end));
      return { ...place, start: place.start + (heading?.[0].length ?? 0) };
    })
    .filter(({ start: from, end }) => draft.slice(from, end).trim() !== '');
}

/**
 * Reports of a text, at least one. Only METAR, SPECI and TAF can stand
 * together; another type is one report.
 * @param draft - Text of the editor
 * @param chosen - Chosen type, for a text that names none
 * @example
 * // listReports('METAR A=\nMETAR B=', 'auto').length; // 2
 */
export function listReports(draft: string, chosen: string): ReportSlice[] {
  const type = typeOf(draft, chosen);
  const places = canRepeat(type) ? placesOf(draft) : [];
  if (places.length < 2) {
    return [{ text: draft, start: 0, end: draft.length, type }];
  }
  let before = type;
  return places.map(({ start, end }) => {
    const text = draft.slice(start, end);
    before = detectReportType(text) ?? before;
    return { text, start, end, type: before };
  });
}

/**
 * Text of a pasted bulletin without its heading. A bulletin can name the type
 * once for all its reports; the service needs it in each one.
 * @param text - Pasted or typed text
 * @example
 * // fromBulletin('SATT31 TTPP 241200\nMETAR TTPP A=\nTBPB B='); // 'METAR TTPP A=\nMETAR TBPB B='
 */
export function fromBulletin(text: string): string {
  const body = withoutHeading(text);
  if (body === text) {
    return text;
  }
  const bare = listReports(body, 'auto').filter(
    (report) => detectReportType(report.text) === null,
  );
  return bare.reduceRight(
    (all, { start, type }) => `${all.slice(0, start)}${type} ${all.slice(start)}`,
    body,
  );
}

/** Text with an equals sign at its end. */
function closed(text: string): string {
  return text.trimEnd().endsWith('=') ? text : `${text.trimEnd()}=`;
}

/**
 * Put a changed report back in the text.
 * @param draft - Text of the editor
 * @param chosen - Chosen type
 * @param index - Place of the report
 * @param text - New text of the report
 * @example
 * // replaceReport('METAR A=\nMETAR B=', 'METAR', 1, 'METAR C='); // 'METAR A=\nMETAR C='
 */
export function replaceReport(
  draft: string,
  chosen: string,
  index: number,
  text: string,
): string {
  const reports = listReports(draft, chosen);
  const { start, end } = reports[index] as ReportSlice;
  const next = draft.slice(0, start) + text + draft.slice(end);
  if (reports.length === 1 || listReports(next, chosen).length === reports.length) {
    return next;
  }
  return reports
    .map((report, place) => {
      const own = place === index ? text : report.text;
      return place < reports.length - 1 ? closed(own) : own;
    })
    .join('\n');
}

/**
 * Add a report with the type and the times of the one in use.
 * @param draft - Text of the editor
 * @param chosen - Chosen type
 * @param index - Report in use
 * @example
 * // addReport('METAR TTPP 241200Z=', 'METAR', 0); // 'METAR TTPP 241200Z=\nMETAR 241200Z='
 */
export function addReport(draft: string, chosen: string, index: number): string {
  const { text, type } = listReports(draft, chosen)[index] as ReportSlice;
  const form = formOf(startState(type, text));
  const times = ['time', 'valid'].map((id) => fieldOf(form, id)?.text);
  const added = [type, ...times].filter(Boolean).join(' ');
  const before = draft.trim() === '' ? type : draft.trimEnd();
  return `${closed(before)}\n${added}=`;
}

/**
 * Take a report out of the text.
 * @param draft - Text of the editor
 * @param chosen - Chosen type
 * @param index - Place of the report
 * @example
 * // removeReport('METAR A=\nMETAR B=', 'METAR', 0); // 'METAR B='
 */
export function removeReport(draft: string, chosen: string, index: number): string {
  const reports = listReports(draft, chosen);
  const { start, end } = reports[index] as ReportSlice;
  return index === reports.length - 1
    ? draft.slice(0, start).trimEnd()
    : draft.slice(0, start) + draft.slice(end).trimStart();
}

/**
 * Report as it is sent: one that is wrapped over lines goes on one line, with
 * each character in its place, because the service reads a line as a report.
 * @param text - Report text
 * @param type - Report type
 * @example
 * // oneLine('METAR TTPP\n241200Z=', 'METAR'); // 'METAR TTPP 241200Z='
 */
export function oneLine(text: string, type: TacProduct): string {
  return canRepeat(type) ? text.replace(/\s/g, ' ') : text;
}
