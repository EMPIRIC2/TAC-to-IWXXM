/**
 * Search in one part of an IWXXM file. Results are spans in the whole file.
 * [Corpus: fr FR-108]
 */
import type { BreakdownPart, XmlSlice } from './types';

/** Escape text for a pattern. */
const escapeText = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Text as an XML file writes it. */
const xmlText = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Pattern for an element with this text.
 * @example
 * // leaf('iwxxm:qnh', '1013');
 */
export function leaf(name: string, text: string | number): RegExp {
  const value = escapeText(xmlText(String(text)));
  return new RegExp(`<${name}(?: [^>]*)?>${value}</${name}>`);
}

/**
 * Pattern for an element with this number, with or without decimals.
 * @example
 * // leafNumber('iwxxm:airTemperature', 29);
 */
export function leafNumber(name: string, value: number): RegExp {
  return new RegExp(
    `<${name}(?: [^>]*)?>${escapeText(String(value))}(?:\\.0+)?</${name}>`,
  );
}

/**
 * Pattern for an element that holds this text, under any name.
 * @example
 * // anyLeaf('RUSSIA');
 */
export function anyLeaf(text: string): RegExp {
  const value = escapeText(xmlText(text)).replace(/\s+/g, '\\s+');
  return new RegExp(`<[\\w:]+(?: [^>]*)?>${value}</[\\w:]+>`);
}

/**
 * Pattern for an element that links to a code.
 * @example
 * // codeLink('iwxxm:amount', 'FEW');
 */
export function codeLink(name: string, code: string): RegExp {
  return new RegExp(`<${name} [^>]*xlink:href="[^"]*/${escapeText(code)}"/>`);
}

/**
 * Pattern for an empty element with a reason.
 * @example
 * // nilElement('iwxxm:cloud');
 */
export function nilElement(name: string): RegExp {
  return new RegExp(`<${name} [^>]*nilReason="[^"]*"/>`);
}

/**
 * Pattern for the start of an element, without its attributes.
 * @example
 * // tagStart('iwxxm:METAR');
 */
export function tagStart(name: string): RegExp {
  return new RegExp(`<${name}(?![\\w:])`);
}

/**
 * One part of the file. A pattern found twice gives the next match each time,
 * so repeated groups follow the order of the TAC.
 * @example
 * // new XmlRegion(xml).take(/<iwxxm:qnh/);
 */
export class XmlRegion {
  private readonly next = new Map<string, number>();

  constructor(
    readonly xml: string,
    readonly start = 0,
    readonly end = xml.length,
  ) {}

  /** Next match. With a capture group, the span of that group. */
  take(pattern: RegExp): XmlSlice | null {
    const search = new RegExp(pattern.source, `${pattern.flags}g`);
    search.lastIndex = this.next.get(pattern.source) ?? this.start;
    const match = search.exec(this.xml);
    if (!match || search.lastIndex > this.end) {
      return null;
    }
    this.next.set(pattern.source, search.lastIndex);
    const text = match[1] ?? match[0];
    const start = match.index + match[0].indexOf(text);
    return { start, end: start + text.length };
  }

  /** The n-th element with this name, or an empty part when there is none. */
  block(name: string, index = 0): XmlRegion {
    const open = new RegExp(`<${name}(?:\\s[^>]*)?>`, 'g');
    open.lastIndex = this.start;
    let match = open.exec(this.xml);
    for (let left = index; match && left > 0; left -= 1) {
      match = open.exec(this.xml);
    }
    if (!match || match.index >= this.end) {
      return new XmlRegion(this.xml, this.end, this.end);
    }
    const close = match[0].endsWith('/>')
      ? open.lastIndex
      : this.xml.indexOf(`</${name}>`, open.lastIndex);
    return new XmlRegion(this.xml, match.index, close);
  }
}

/**
 * One part, with the span that holds it.
 * @example
 * // part('29', 'Air 29 °C', null).xmlStart; // null
 */
export function part(
  tac: string,
  meaning: string,
  slice: XmlSlice | null,
): BreakdownPart {
  return {
    tac,
    meaning,
    xmlStart: slice?.start ?? null,
    xmlEnd: slice?.end ?? null,
    same: false,
  };
}

/**
 * Parts that share one piece of the file.
 * @example
 * // sharedParts([['SH', 'Showers'], ['RA', 'Rain']], null).length; // 2
 */
export function sharedParts(
  items: [string, string][],
  slice: XmlSlice | null,
): BreakdownPart[] {
  return items.map(([tac, meaning], index) => ({
    ...part(tac, meaning, slice),
    same: index > 0 && slice !== null,
  }));
}
