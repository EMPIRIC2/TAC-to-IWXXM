/**
 * Read a report file for Convert: .txt .metar .tac .xml or .gz, up to 1 MB.
 * An IWXXM document skips Convert and goes straight to Validate.
 * [Corpus: fr FR-085] [Corpus: ui-style §Convert §Report options]
 */
import { inflateGzipToText, isGzipFileName } from './gunzip';
import { looksLikeIwxxmDocument } from './inputKind';
import { WORK_COPY } from './workPagesCopy';

/** Largest file Convert reads. */
export const MAX_UPLOAD_BYTES = 1024 * 1024;
/** File endings Convert accepts. */
export const UPLOAD_EXTENSIONS = ['.txt', '.metar', '.tac', '.xml', '.gz'] as const;

/**
 * A file that could not be read, with the operator's message.
 * @example
 * // throw new UploadError('This file is empty.');
 */
export class UploadError extends Error {}

/**
 * What a file holds.
 * @example
 * const file = { kind: 'tac', text: 'METAR TTPP', name: 'a.txt' };
 */
export interface UploadedReport {
  kind: 'tac' | 'iwxxm';
  text: string;
  name: string;
}

/**
 * Read one file.
 * @param file - Picked or dropped file
 * @example
 * // await readReportFile(new File(['METAR TTPP'], 'a.txt'));
 */
export async function readReportFile(file: File): Promise<UploadedReport> {
  const lower = file.name.toLowerCase();
  if (!UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    throw new UploadError(WORK_COPY.fileTypeRefused);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError(WORK_COPY.fileTooLarge);
  }
  let text: string;
  try {
    text = isGzipFileName(file.name)
      ? await inflateGzipToText(file)
      : await file.text();
  } catch {
    throw new UploadError(WORK_COPY.fileUnreadable);
  }
  if (text.length > MAX_UPLOAD_BYTES) {
    throw new UploadError(WORK_COPY.fileTooLarge);
  }
  if (!text.trim()) {
    throw new UploadError(WORK_COPY.fileEmpty);
  }
  const name = file.name.replace(/\.gz$/i, '');
  return { kind: looksLikeIwxxmDocument(text) ? 'iwxxm' : 'tac', text, name };
}

/** IWXXM root element names and the report type each one is. */
const ROOT_PRODUCTS: Array<[RegExp, string]> = [
  [/<iwxxm:SPECI\b/, 'SPECI'],
  [/<iwxxm:METAR\b/, 'METAR'],
  [/<iwxxm:TAF\b/, 'TAF'],
  [/<iwxxm:AIRMET\b/, 'AIRMET'],
  [/<iwxxm:VolcanicAshAdvisory\b/, 'VAA'],
  [/<iwxxm:TropicalCycloneAdvisory\b/, 'TCA'],
  [/<iwxxm:SpaceWeatherAdvisory\b/, 'SWXA'],
];

/**
 * Report type of an IWXXM document; SIGMET when no other root matches.
 * @example
 * // productOfXml('<iwxxm:TAF/>'); // 'TAF'
 */
export function productOfXml(xml: string): string {
  return ROOT_PRODUCTS.find(([re]) => re.test(xml))?.[1] ?? 'SIGMET';
}
