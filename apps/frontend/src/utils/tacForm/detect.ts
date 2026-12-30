/**
 * Type of a pasted report, and its WMO heading line.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { TacProduct } from '../tacProduct';

const HEADING = /^\s*[A-Z]{4}\d{2} [A-Z]{4} \d{6}(?: [A-Z]{3})?\s+/;

const STARTS: readonly (readonly [RegExp, TacProduct | null])[] = [
  [/^(METAR|SPECI|TAF|VONA)\b/, null],
  [/^[A-Z]{4} (SIGMET|AIRMET)\b/, null],
  [/^(?:VA|VOLCANIC ASH) ADVISORY\b/, 'VAA'],
  [/^(?:TC|TROPICAL CYCLONE) ADVISORY\b/, 'TCA'],
  [/^(?:SWX|SPACE WEATHER) ADVISORY\b/, 'SWXA'],
];

/**
 * Report type that a text starts with, after a WMO heading line, or null.
 * @param text - Report text
 * @example
 * // detectReportType('TAF TTPP 241130Z'); // 'TAF'
 */
export function detectReportType(text: string): TacProduct | null {
  const report = text.toUpperCase().replace(HEADING, '').trimStart();
  for (const [pattern, type] of STARTS) {
    const match = pattern.exec(report);
    if (match) {
      return type ?? (match[1] as TacProduct);
    }
  }
  return null;
}

/**
 * Report text without a WMO heading line above it. A text that is not yet a
 * report keeps its first line.
 * @param text - Pasted or typed text
 * @example
 * // withoutHeading('FTCA31 TTPP 241100\nTAF TTPP'); // 'TAF TTPP'
 */
export function withoutHeading(text: string): string {
  const heading = HEADING.exec(text.toUpperCase());
  return heading && detectReportType(text) ? text.slice(heading[0].length) : text;
}
