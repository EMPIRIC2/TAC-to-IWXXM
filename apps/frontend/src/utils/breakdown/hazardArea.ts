/**
 * Areas of a hazard: closed shapes, circles, and lines.
 * [Corpus: fr FR-108]
 */
import type { BreakdownPart, Found, XmlSlice } from './types';
import type { Rule, RuleContext } from './segment';
import { NOTES } from './sharedRules';
import { sidesWord } from './hazardTerms';
import { LAT, LON, POINT, coordinatePairs, pairOf, positionWords } from './position';
import { COMPASS_CODE, capital, compassWords, grouped } from './terms';
import type { XmlRegion } from './xmlRegion';
import { leafNumber, part } from './xmlRegion';

const DISTANCES: Record<string, [string, string]> = {
  NM: ['NM', 'NM radius'],
  KM: ['km', 'km radius'],
};

/**
 * The pair of numbers of one position in the file.
 * @example
 * // pointSlice(region, 'N2706 W07306');
 */
export function pointSlice(region: XmlRegion, point: string): XmlSlice | null {
  return pairOf(region.xml, coordinatePairs(region, 'gml:pos'), point);
}

/**
 * Corners as parts, without the last one when it closes the area.
 * @example
 * // cornerPoints('N10 W060 - N12 W060 - N10 W060').length; // 2
 */
export function cornerPoints(text: string): string[] {
  const points = Array.from(text.matchAll(new RegExp(POINT, 'g')), ([point]) =>
    point.replace(/\s+/g, ' '),
  );
  const closed = points.length > 1 && points[0] === points.at(-1);
  return closed ? points.slice(0, -1) : points;
}

/** One part per corner, each with its own numbers in the file. */
function cornerParts(points: string[], scope: XmlRegion): BreakdownPart[] {
  const pairs = coordinatePairs(scope, 'gml:posList');
  return points.map((point) =>
    part(point, positionWords(point), pairOf(scope.xml, pairs, point)),
  );
}

const CLOSED_AREA: Rule = {
  find: new RegExp(`WI\\s+${POINT}(?:\\s*-\\s*${POINT}){2,}`),
  read: ([text], { scope }) => {
    const points = cornerPoints(String(text));
    return {
      words: `Inside a ${sidesWord(points.length)}-sided area`,
      note: NOTES.area,
      parts: [
        part('WI', 'Within a closed area', scope.take(/<gml:PolygonPatch>/)),
        ...cornerParts(points, scope),
      ],
    };
  },
};

/**
 * Circle around the cyclone centre.
 * @example
 * // circleFound('WI 250NM OF TC CENTRE', region);
 */
export function circleFound(text: string, scope: XmlRegion): Found {
  const [, distance, unit] = /WI\s+(\d+)(NM|KM)/.exec(text) as RegExpExecArray;
  const radius = Number(distance);
  const [short, long] = DISTANCES[String(unit)]!;
  const circle = scope.block('gml:CircleByCenterPoint');
  return {
    words: `Within ${grouped(radius)} ${short} of the cyclone centre`,
    parts: [
      part(
        `WI ${distance}${unit}`,
        `Circle, ${grouped(radius)} ${long}`,
        circle.take(leafNumber('gml:radius', radius)),
      ),
      part(
        'OF TC CENTRE',
        'Centred on the cyclone',
        circle.take(/<gml:pos>([^<]+)<\/gml:pos>/),
      ),
    ],
  };
}

const CIRCLE: Rule = {
  find: /WI\s+\d+(?:NM|KM)\s+OF\s+TC\s+CENTRE/,
  read: ([text], { scope }) => circleFound(String(text), scope),
};

const CYCLONE_CENTRE: Rule = {
  find: new RegExp(`TC\\s+CENTRE\\s+PSN\\s+(${POINT})`),
  read: ([, point], { scope }) => {
    const place = String(point).replace(/\s+/g, ' ');
    return {
      words: `Cyclone centre at ${positionWords(place)}`,
      note: NOTES.area,
      parts: [part(place, 'Centre position', pointSlice(scope, place))],
    };
  },
};

const WHOLE_REGION: Rule = {
  find: /ENTIRE\s+(?:FIR\/UIR|FIR|UIR|CTA)/,
  read: ([text]) => ({
    words: 'The whole region',
    parts: [part(String(text), 'All of the flight information region', null)],
  }),
};

/** One word or place of an area that lines describe. */
const LINE_PIECE = `(?:(?:${COMPASS_CODE})\\s+OF(?:\\s+LINE)?|${POINT}|${LAT}|${LON}|WI\\s+\\d+(?:KM|NM)\\s+OF(?:\\s+LINE)?|AND|-)`;

/** Meaning of one piece of a line area. */
function pieceMeaning(piece: string): string {
  if (/\d(?:KM|NM)/.test(piece)) {
    const [, distance, unit] = /(\d+)(KM|NM)/.exec(piece) as RegExpExecArray;
    const [short] = DISTANCES[String(unit)]!;
    return `Within ${grouped(Number(distance))} ${short} of${piece.endsWith('LINE') ? ' a line' : ''}`;
  }
  const side = /^([NSEW]+)\s+OF/.exec(piece);
  if (side) {
    const line = piece.endsWith('LINE') ? ' a line' : '';
    return `${capital(compassWords(String(side[1])))} of${line}`;
  }
  return positionWords(piece);
}

/** Part of the file that holds one piece of a line area. */
function pieceSlice(
  piece: string,
  pairs: XmlSlice[],
  context: RuleContext,
): XmlSlice | null {
  if (new RegExp(`^${POINT}$`).test(piece)) {
    return pairOf(context.scope.xml, pairs, piece);
  }
  return piece.includes(' OF') ? context.scope.take(/<gml:PolygonPatch>/) : null;
}

const LINE_AREA: Rule = {
  find: new RegExp(`${LINE_PIECE}(?:\\s*${LINE_PIECE})+`),
  read: ([text], context) => {
    const pieces = Array.from(
      String(text).matchAll(new RegExp(LINE_PIECE, 'g')),
      ([piece]) => piece.replace(/\s+/g, ' '),
    ).filter((piece) => piece !== '-' && piece !== 'AND');
    const pairs = coordinatePairs(context.scope, 'gml:posList');
    const meanings = pieces.map(pieceMeaning);
    const [first, second] = meanings;
    return {
      words: pieces.length === 2 ? `${first} ${second}` : `${first}, and more limits`,
      note: NOTES.area,
      parts: pieces.map((piece, index) =>
        part(piece, String(meanings[index]), pieceSlice(piece, pairs, context)),
      ),
    };
  },
};

/** Area rules, in the order they are tried. */
export const AREA_RULES: Rule[] = [
  CLOSED_AREA,
  CIRCLE,
  CYCLONE_CENTRE,
  WHOLE_REGION,
  LINE_AREA,
];
