/**
 * Parts that several advisory lines use: dates, positions and ash layers.
 * [Corpus: fr FR-108]
 */
import { cornerPoints } from './hazardArea';
import { heightWords, limitSlice } from './hazardHeight';
import { positionWords } from './position';
import { clock, ordinal } from './terms';
import type { BreakdownPart, XmlSlice } from './types';
import type { XmlRegion } from './xmlRegion';
import { leafNumber, part } from './xmlRegion';

/**
 * Date and time of a line: `20240923/0130Z` or `23/0100Z`.
 * @example
 * const stamp = { text: '23/0100Z', date: '', day: '23', time: '0100' };
 */
export interface Stamp {
  text: string;
  /** `20240923`, or empty when the line gives the day only. */
  date: string;
  day: string;
  time: string;
}

/**
 * First date and time in a value.
 * @example
 * // stampOf('23/0100Z').day; // '23'
 */
export function stampOf(value: string): Stamp | null {
  const match = /(\d{4}(?:0[1-9]|1[0-2]))?(\d{2})\/(\d{4})Z/.exec(value);
  if (!match) {
    return null;
  }
  const [text, month = '', day, time] = match;
  return {
    text,
    date: month ? `${month}${day}` : '',
    day: String(day),
    time: String(time),
  };
}

/**
 * `23rd, 01:30 UTC`.
 * @example
 * // stampWords({ date: '', day: '23', time: '0130' }); // '23rd, 01:30 UTC'
 */
export function stampWords({ day, time }: Stamp): string {
  return `${ordinal(day)}, ${clock(time)} UTC`;
}

/**
 * The time element with this date and time.
 * @example
 * // stampSlice(region, { date: '20240923', day: '23', time: '0130' })?.text;
 */
export function stampSlice(region: XmlRegion, stamp: Stamp): XmlSlice | null {
  const { date, day, time } = stamp;
  const when = date
    ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${day}`
    : `\\d{4}-\\d\\d-${day}`;
  return region.take(
    new RegExp(`<gml:timePosition>${when}T${clock(time)}:00Z</gml:timePosition>`),
  );
}

/**
 * One coordinate in words: `54°03′ north`.
 * @example
 * // sideWords('N5403'); // '54°03′ north'
 */
export function sideWords(code: string): string {
  const names: Record<string, string> = {
    N: 'north',
    S: 'south',
    E: 'east',
    W: 'west',
  };
  return `${positionWords(code).slice(0, -1)} ${names[code.charAt(0)]}`;
}

/**
 * Corner list as one part: `N5400 E15930 - …`.
 * @example
 * // areaPart('N5400 E15930 - N5500 E16000 - N5300 E16100', region)?.code;
 */
export function areaPart(value: string, region: XmlRegion): BreakdownPart | null {
  const points = cornerPoints(value);
  if (points.length < 3) {
    return null;
  }
  const list = region.take(/<gml:posList>([^<]+)<\/gml:posList>/);
  return part(
    `${points[0]} - …`,
    `Area with ${points.length} corners`,
    list && openCorners(list, region.xml, points.length),
  );
}

/** Span of the first corners of a list, without the one that closes the area. */
function openCorners(list: XmlSlice, xml: string, count: number): XmlSlice {
  const text = xml.slice(list.start, list.end);
  const pattern = new RegExp(`\\S+(?:\\s+\\S+){0,${count * 2 - 1}}`);
  const [found] = pattern.exec(text) as RegExpExecArray;
  const start = list.start + text.indexOf(found);
  return { start, end: start + found.length };
}

/**
 * Bottom and top of an ash layer.
 * @example
 * const layer = { low: 'FL250', high: '300', words: 'from FL250 to FL300' };
 */
export interface AshLayer {
  low: string;
  high: string;
  words: string;
}

/**
 * Layer in an ash line: `FL250/300` or `SFC/FL270`.
 * @example
 * // ashLayer('SFC/FL270')?.high; // 'FL270'
 */
export function ashLayer(value: string): AshLayer | null {
  const match = /(SFC|FL\d{3})\/(FL)?(\d{3})/.exec(value);
  if (!match) {
    return null;
  }
  const [, low, prefix = '', top] = match;
  return {
    low: String(low),
    high: `${prefix}${top}`,
    words: `from ${low === 'SFC' ? 'the surface' : low} to FL${top}`,
  };
}

/**
 * Observed layer: one part for each limit.
 * @example
 * // observedLayerParts(layer, region).length; // 2
 */
export function observedLayerParts(
  layer: AshLayer,
  region: XmlRegion,
): BreakdownPart[] {
  return [
    part(
      layer.low,
      'Bottom of the ash',
      limitSlice(region, 'aixm:lowerLimit', layer.low),
    ),
    part(
      layer.high,
      'Top of the ash',
      limitSlice(region, 'aixm:upperLimit', layer.high),
    ),
  ];
}

/**
 * Forecast layer: one part, or two when it starts at the surface.
 * @example
 * // forecastLayerParts(layer, region).length; // 1
 */
export function forecastLayerParts(
  layer: AshLayer,
  region: XmlRegion,
): BreakdownPart[] {
  const top = limitSlice(region, 'aixm:upperLimit', layer.high);
  if (layer.low !== 'SFC') {
    return [part(`${layer.low}/${layer.high}`, 'Bottom and top', top)];
  }
  return [
    part('SFC', 'From the surface', limitSlice(region, 'aixm:lowerLimit', 'SFC')),
    part(layer.high, `Up to ${heightWords(layer.high)}`, top),
  ];
}

/**
 * Value with a unit in metres or kilometres, as the file writes it.
 * @example
 * // metresSlice(region, 'iwxxm:summitElevation', 4750);
 */
export function metresSlice(
  region: XmlRegion,
  element: string,
  value: number,
): XmlSlice | null {
  return region.take(leafNumber(element, value));
}
