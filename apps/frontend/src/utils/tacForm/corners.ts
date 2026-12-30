/**
 * Positions and corners as a report writes them: `N1200 W06000`.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { HAZARD_COPY, badCorner, cornerCount } from '../convertHazardCopy';

/**
 * Latitude and longitude in degrees; north and east are positive.
 * @example
 * // const point: Point = [12, -60];
 */
export type Point = readonly [number, number];

const POSITION = /^([NS])(\d\d)(\d\d)? ?([EW])(\d{3})(\d\d)?$/;
const PLACE = '[NS]\\d{2,4} ?[EW]\\d{3,5}';
const RUN = new RegExp(`${PLACE}(?:\\s*-\\s*${PLACE})*`);

/**
 * Longitude between -180 and 180.
 * @example
 * // wrap(190); // -170
 */
export function wrap(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/**
 * Read one position, or null when it is not one.
 * @example
 * // readPoint('N1230 W06000'); // [12.5, -60]
 */
export function readPoint(text: string): Point | null {
  const match = POSITION.exec(text.trim().replace(/\s+/g, ' '));
  if (!match) {
    return null;
  }
  const [, north, latitude, up = '0', east, longitude, over = '0'] = match;
  const y = Number(latitude) + Number(up) / 60;
  const x = Number(longitude) + Number(over) / 60;
  if (y > 90 || x > 180 || Number(up) > 59 || Number(over) > 59) {
    return null;
  }
  return [north === 'S' ? -y : y, east === 'W' ? -x : x];
}

/** Degrees and minutes with leading zeros. */
function degrees(value: number, width: number): string {
  const minutes = Math.round(Math.abs(value) * 60);
  const pad = (part: number, size: number) => String(part).padStart(size, '0');
  return pad(Math.floor(minutes / 60), width) + pad(minutes % 60, 2);
}

/**
 * Write one position.
 * @example
 * // writePoint([12.5, -60]); // 'N1230 W06000'
 */
export function writePoint([latitude, longitude]: Point): string {
  const north = `${latitude < 0 ? 'S' : 'N'}${degrees(latitude, 2)}`;
  return `${north} ${longitude < 0 ? 'W' : 'E'}${degrees(longitude, 3)}`;
}

/** Corners of a text, without the last one when it closes the area. */
function open(lines: string[]): string[] {
  return lines.length > 3 && lines[0] === lines.at(-1) ? lines.slice(0, -1) : lines;
}

/**
 * Corners of an area, one per line, without the closing corner.
 * @param text - Area in the report
 * @example
 * // cornerLines('N12 W060 - N14 W058 - N12 W056 - N12 W060').length; // 3
 */
export function cornerLines(text: string): string[] {
  const parts = text.split('-').map((part) => part.trim().replace(/\s+/g, ' '));
  return open(parts.filter(Boolean));
}

/**
 * Area of the report from its corners; more than two corners are closed.
 * @param lines - Corners
 * @example
 * // areaText(['N12 W060', 'N14 W058', 'N12 W056']);
 */
export function areaText(lines: string[]): string {
  const clean = lines
    .map((line) => line.toUpperCase().replace(/[-\s=]+/g, ' '))
    .map((line) => line.trim())
    .filter(Boolean);
  const closed = clean.length > 2 ? [...clean, clean[0]] : clean;
  return closed.join(' - ');
}

/**
 * Lines that are positions.
 * @example
 * // readPoints(['N1200 W06000', 'N12']).length; // 1
 */
export function readPoints(lines: string[]): Point[] {
  return lines.map(readPoint).filter((point) => point !== null);
}

/**
 * First run of positions in a value.
 * @example
 * // pointsOf('FL250/300 N5400 E15930 - N5400 E16100 MOV SE 20KT').length; // 2
 */
export function pointsOf(value: string): Point[] {
  const run = RUN.exec(value)?.[0] ?? '';
  return readPoints(cornerLines(run));
}

/**
 * Put positions in a value, in the place of its first run of positions.
 * @param value - Value of a line
 * @param points - New positions
 * @param start - Text for an empty value, like a time
 * @example
 * // withPoints('25/1800Z N2706 W07306', [[28, -74]], ''); // '25/1800Z N2800 W07400'
 */
export function withPoints(value: string, points: Point[], start: string): string {
  const run = RUN.exec(value);
  const old = run ? run[0].split('-').map((part) => part.trim()) : [];
  const isClosed = old.length > 3 && old[0] === old.at(-1);
  const next = points.map(writePoint);
  const text = (isClosed && next.length > 2 ? [...next, next[0]] : next).join(' - ');
  const tidy = (line: string) => line.replace(/\s+/g, ' ').trim();
  if (run) {
    const end = run.index + run[0].length;
    return tidy(value.slice(0, run.index) + text + value.slice(end));
  }
  if (value.includes('NO VA EXP')) {
    return text ? value.replace('NO VA EXP', text) : value;
  }
  const line = value.trim() || start;
  const move = line.search(/\s*\bMOV\b/);
  return move < 0
    ? tidy(`${line} ${text}`)
    : tidy(`${line.slice(0, move)} ${text} ${line.slice(move)}`);
}

/** Whether two edges cross each other. */
function edgesCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * Whether edges of an area cross.
 * @example
 * // isCrossed([[0, 0], [1, 1], [0, 1], [1, 0]]); // true
 */
export function isCrossed(points: readonly Point[]): boolean {
  const next = (index: number) => points[(index + 1) % points.length] as Point;
  return points.some((point, i) =>
    points.some(
      (other, j) =>
        j > i + 1 &&
        !(i === 0 && j === points.length - 1) &&
        edgesCross(point, next(i), other, next(j)),
    ),
  );
}

/**
 * Words below the corners of an area.
 * @example
 * // { level: 'error', text: 'Line 2 is not a position, like N1200 W06000' }
 */
export interface AreaStatus {
  level: 'error' | 'ok';
  text: string;
}

/**
 * Number of corners, or the first thing that is wrong with them.
 * @param text - Area in the report
 * @example
 * // areaStatus('N1200 W06000').text; // '1 corner, needs at least 3'
 */
export function areaStatus(text: string): AreaStatus {
  const lines = cornerLines(text);
  if (lines.length === 0) {
    return { level: 'ok', text: HAZARD_COPY.noCorners };
  }
  const points = lines.map(readPoint);
  const bad = points.indexOf(null);
  if (bad >= 0) {
    return { level: 'error', text: badCorner(bad + 1) };
  }
  const count = cornerCount(lines.length);
  if (lines.length < 3) {
    return { level: 'error', text: `${count}${HAZARD_COPY.needsThree}` };
  }
  return isCrossed(points as Point[])
    ? { level: 'error', text: `${count}${HAZARD_COPY.edgesCross}` }
    : { level: 'ok', text: count };
}
