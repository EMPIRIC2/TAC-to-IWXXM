/**
 * Latitude and longitude in a TAC report and in the IWXXM file.
 * [Corpus: fr FR-108]
 */
import type { XmlSlice } from './types';
import type { XmlRegion } from './xmlRegion';

/** Pattern of a latitude, then of a longitude, without capture groups. */
export const LAT = '[NS]\\d{2}(?:\\d{2})?';
export const LON = '[EW]\\d{3}(?:\\d{2})?';
export const POINT = `${LAT}\\s+${LON}`;

/** Largest difference from rounding in the file. */
const TOLERANCE = 0.006;

/** Degrees and minutes digits of `N1200` or `W06000`. */
function digits(code: string): [string, string] {
  const degrees = /^[NS]/.test(code) ? 3 : 4;
  return [code.slice(1, degrees), code.slice(degrees) || '00'];
}

/**
 * Decimal degrees; south and west are negative.
 * @example
 * // decimalDegrees('W06030'); // -60.5
 */
export function decimalDegrees(code: string): number {
  const [degrees, minutes] = digits(code);
  const value = Number(degrees) + Number(minutes) / 60;
  return /^[SW]/.test(code) ? -value : value;
}

/**
 * Position in words: `N1200` gives `12°00′N`.
 * @example
 * // positionWords('N1200 W06000'); // '12°00′N 60°00′W'
 */
export function positionWords(text: string): string {
  return text
    .split(/\s+/)
    .map((code) => {
      const [degrees, minutes] = digits(code);
      return `${Number(degrees)}°${minutes}′${code[0]}`;
    })
    .join(' ');
}

/** The number in the file is the one in the TAC. */
const near = (text: string | undefined, code: string) =>
  Math.abs(Number(text) - decimalDegrees(code)) < TOLERANCE;

/**
 * Pairs of numbers in the next position or area of a region.
 * @example
 * // coordinatePairs(region, 'gml:pos');
 */
export function coordinatePairs(
  region: XmlRegion,
  element: 'gml:pos' | 'gml:posList',
): XmlSlice[] {
  const list = region.take(new RegExp(`<${element}(?: [^>]*)?>([^<]+)</${element}>`));
  if (!list) {
    return [];
  }
  const text = region.xml.slice(list.start, list.end);
  return Array.from(text.matchAll(/\S+\s+\S+/g), (pair) => ({
    start: list.start + pair.index,
    end: list.start + pair.index + pair[0].length,
  }));
}

/**
 * The pair that holds a TAC position.
 * @example
 * // pairOf(xml, pairs, 'N1200 W06000');
 */
export function pairOf(xml: string, pairs: XmlSlice[], point: string): XmlSlice | null {
  const [lat, lon] = point.split(/\s+/) as [string, string];
  return (
    pairs.find((pair) => {
      const [first, second] = xml.slice(pair.start, pair.end).split(/\s+/);
      return near(first, lat) && near(second, lon);
    }) ?? null
  );
}
