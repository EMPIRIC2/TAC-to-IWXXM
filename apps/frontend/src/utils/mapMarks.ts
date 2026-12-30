/**
 * Shapes, movement arrow and cloud radius of the drawing map.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import { HAZARD_COPY } from './convertHazardCopy';
import { snap, toPixel, toPoint, type MapSize, type MapView } from './mapView';
import { wrap, type Point } from './tacForm/corners';
import type { MapLayer, Motion } from './tacForm/layers';

const RADIANS = Math.PI / 180;
const COMPASS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];
const MAX_KNOTS = 60;
const RING_LIMITS = [10, 600] as const;

/**
 * Shape that can be put on the map.
 * @example
 * // const kind: ShapeKind = 'band';
 */
export type ShapeKind = 'four' | 'three' | 'band' | 'point';

/** Name, picture and corners of each shape; corners are parts of its size. */
export const SHAPES: Record<
  ShapeKind,
  { label: string; icon: string; corners: readonly Point[] }
> = {
  four: {
    label: HAZARD_COPY.fourSides,
    icon: 'M4 3H20V15H4Z',
    corners: [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ],
  },
  three: {
    label: HAZARD_COPY.triangle,
    icon: 'M12 2L21 16H3Z',
    corners: [
      [1, 0],
      [-1, 1.1],
      [-1, -1.1],
    ],
  },
  band: {
    label: HAZARD_COPY.band,
    icon: 'M2 11L17 3L22 7L7 15Z',
    corners: [
      [0.75, 1.2],
      [1.05, 1.6],
      [-0.75, -1.2],
      [-1.05, -1.6],
    ],
  },
  point: {
    label: '',
    icon: 'M12 3a6 6 0 1 0 .01 0M12 7v4M10 9h4',
    corners: [],
  },
};

/**
 * Points of a shape that is put on the map.
 * @param kind - Shape
 * @param at - Its middle
 * @param view - View
 * @param size - Size of the map
 * @example
 * // shapeAt('three', [12, -60], view, size).length; // 3
 */
export function shapeAt(
  kind: ShapeKind,
  at: Point,
  view: MapView,
  size: MapSize,
): Point[] {
  if (kind === 'point') {
    return [snap(at, 'point')];
  }
  const half = (size.height / view.scale) * 0.2;
  const across = (half * 1.3) / Math.cos(view.latitude * RADIANS);
  return SHAPES[kind].corners.map(([up, right]) =>
    snap([at[0] + up * half, wrap(at[1] + right * across)], 'area'),
  );
}

/**
 * Middle of some points, in pixels.
 * @example
 * // middleOf([[14, -62]], view, size); // [380, 213]
 */
export function middleOf(
  points: readonly Point[],
  view: MapView,
  size: MapSize,
): readonly [number, number] {
  const pixels = points.map((point) => toPixel(point, view, size));
  const mean = (axis: 0 | 1) =>
    pixels.reduce((sum, pixel) => sum + pixel[axis], 0) / pixels.length;
  return [mean(0), mean(1)];
}

/** Point between two corners. */
function halfway(a: Point, b: Point): Point {
  const across = wrap(b[1] - a[1]) / 2;
  return snap([(a[0] + b[0]) / 2, wrap(a[1] + across)], 'area');
}

/**
 * Points of an area with one more corner after a corner.
 * @param points - Corners
 * @param index - Corner before the new one
 * @param added - New corner, or nothing for the middle of the edge
 * @example
 * // withCorner([[12, -60], [14, -58], [12, -56]], 0)[1]; // [13, -59]
 */
export function withCorner(
  points: readonly Point[],
  index: number,
  added?: Point,
): Point[] {
  const next = points[(index + 1) % points.length] as Point;
  const corner = added ?? halfway(points[index] as Point, next);
  return [...points.slice(0, index + 1), corner, ...points.slice(index + 1)];
}

/**
 * Arrow of a movement: its line, its head, and the places of its handle and words.
 * @example
 * // const { line, head }: MotionArrow = arrowOf(motion, [380, 213]);
 */
export interface MotionArrow {
  line: string;
  head: string;
  tip: readonly [number, number];
  label: readonly [number, number];
}

/**
 * Arrow of a movement; without a speed it is a round handle.
 * @param motion - Movement, or null
 * @param middle - Middle of the area in pixels
 * @example
 * // arrowOf({ direction: 'E', knots: 10 }, [380, 213]).tip; // [424, 213]
 */
export function arrowOf(
  motion: Motion | null,
  middle: readonly [number, number],
): MotionArrow {
  const [x, y] = middle;
  if (!motion?.knots) {
    const head = `M${x - 7} ${y}a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z`;
    return { line: '', head, tip: middle, label: [x, y + 24] };
  }
  const angle = COMPASS.indexOf(motion.direction) * 22.5 * RADIANS;
  const [right, down] = [Math.sin(angle), -Math.cos(angle)];
  const length = 14 + motion.knots * 3;
  const tip = [x + right * length, y + down * length] as const;
  const place = (forward: number, side: number) =>
    `${(tip[0] + right * forward - down * side).toFixed(1)} ${(
      tip[1] +
      down * forward +
      right * side
    ).toFixed(1)}`;
  return {
    line: `M${x} ${y}L${tip[0]} ${tip[1]}`,
    head: `M${place(10, 0)}L${place(-4, 8)}L${place(-4, -8)}Z`,
    tip,
    label: [tip[0], tip[1] + (down < -0.3 ? -20 : 26)],
  };
}

/** Steps on the compass between two directions of a layer. */
function compassStep(layer: MapLayer): number {
  return layer.directions === 8 ? 2 : 1;
}

/**
 * Movement for an arrow that is pulled to a place.
 * @param layer - Layer
 * @param x - Pixels to the right of the middle
 * @param y - Pixels below the middle
 * @example
 * // pulledMotion(layer, 44, 0); // { direction: 'E', knots: 10 }
 */
export function pulledMotion(layer: MapLayer, x: number, y: number): Motion {
  const steps = Math.round((Math.hypot(x, y) - 14) / 3 / 5);
  const step = compassStep(layer);
  const angle = (Math.atan2(x, -y) / RADIANS + 360) % 360;
  const index = (Math.round(angle / (22.5 * step)) * step) % 16;
  return {
    direction: COMPASS[index] as string,
    knots: Math.max(0, Math.min(MAX_KNOTS, steps * 5)),
  };
}

/**
 * Movement after an arrow key: left and right turn it, up and down change the
 * speed by 5 knots.
 * @param layer - Layer
 * @param up - 1 for up, -1 for down
 * @param right - 1 for right, -1 for left
 * @example
 * // turnedMotion(layer, 0, 1).direction;
 */
export function turnedMotion(layer: MapLayer, up: number, right: number): Motion {
  const { direction, knots } = layer.motion ?? { direction: 'N', knots: 0 };
  if (right !== 0) {
    const turn = COMPASS.indexOf(direction) + right * compassStep(layer);
    return { direction: COMPASS[(turn + 16) % 16] as string, knots: knots || 5 };
  }
  return { direction, knots: Math.max(0, Math.min(MAX_KNOTS, knots + up * 5)) };
}

/**
 * Circle around a cyclone.
 * @param centre - Centre
 * @param miles - Radius in nautical miles
 * @example
 * // ringPoints([27, -73], 250).length; // 48
 */
export function ringPoints(centre: Point, miles: number): Point[] {
  const radius = miles / 60;
  return Array.from({ length: 48 }, (_, index) => {
    const angle = index * 7.5 * RADIANS;
    const across = (radius * Math.sin(angle)) / Math.cos(centre[0] * RADIANS);
    return [centre[0] + radius * Math.cos(angle), centre[1] + across] as const;
  });
}

/**
 * Radius within the limits of the map, in steps of 10 nautical miles.
 * @example
 * // ringMiles(1234); // 600
 */
export function ringMiles(miles: number): number {
  const [low, high] = RING_LIMITS;
  return Math.max(low, Math.min(high, Math.round(miles / 10) * 10));
}

/**
 * Radius for a handle that is pulled to a place.
 * @example
 * // pulledRing([27, -73], 500, 213, view, size);
 */
export function pulledRing(
  centre: Point,
  x: number,
  y: number,
  view: MapView,
  size: MapSize,
): number {
  const point = toPoint(x, y, view, size);
  const across = wrap(point[1] - centre[1]) * Math.cos(centre[0] * RADIANS);
  return ringMiles(Math.hypot(point[0] - centre[0], across) * 60);
}
