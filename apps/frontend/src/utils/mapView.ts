/**
 * Place and size of the drawing map: degrees to pixels and back, coastlines
 * and grid lines. It works in the browser and asks no service for tiles.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import { COASTLINE } from '@/data/coastline';
import { wrap, type Point } from './tacForm/corners';
import type { MapLayer } from './tacForm/layers';

/**
 * Size of the map in pixels.
 * @example
 * // const size: MapSize = { width: 760, height: 426 };
 */
export interface MapSize {
  width: number;
  height: number;
}

/**
 * What the map shows: its centre, and pixels for one degree of latitude.
 * @example
 * // const view: MapView = { latitude: 14, longitude: -62, scale: 27 };
 */
export interface MapView {
  latitude: number;
  longitude: number;
  scale: number;
}

/** Eastern Caribbean, for a report without a drawing. */
const HOME = { latitude: 14, longitude: -62, height: 16 };
const RADIANS = Math.PI / 180;
/** Steps in one degree. */
const STEPS = { area: 6, point: 12 } as const;

/** One decimal is enough for a path. */
const round = (value: number) => Math.round(value * 10) / 10;

/** Pixels for one degree of longitude. */
function across(view: MapView): number {
  return view.scale * Math.cos(view.latitude * RADIANS);
}

/** Number between two limits. */
function between(low: number, value: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/**
 * Size of the map for the width of its box.
 * @example
 * // sizeFor(760); // { width: 760, height: 426 }
 */
export function sizeFor(width: number): MapSize {
  return { width, height: Math.round(between(300, width * 0.56, 480)) };
}

/** Lowest, middle and size of some values. */
function spread(values: number[]): { middle: number; length: number } {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return { middle: (low + high) / 2, length: high - low };
}

/**
 * View that fits everything that is drawn.
 * @param layers - Layers of the report
 * @param size - Size of the map
 * @example
 * // fitView([], sizeFor(760)).longitude; // -62
 */
export function fitView(layers: MapLayer[], size: MapSize): MapView {
  const points = layers.flatMap((layer) => layer.points);
  const first = points[0];
  if (!first) {
    const { latitude, longitude, height } = HOME;
    return { latitude, longitude, scale: size.height / height };
  }
  const rows = spread(points.map(([latitude]) => latitude));
  // Longitudes next to the first point, so an area over 180 degrees stays whole.
  const columns = spread(
    points.map(([, longitude]) => first[1] + wrap(longitude - first[1])),
  );
  const ring = Math.max(...layers.map((layer) => layer.ring / 60));
  const height = Math.max(6, rows.length * 1.5 + ring * 2.2);
  const width =
    Math.max(6, columns.length * 1.4 + ring * 2.2) * Math.cos(rows.middle * RADIANS);
  return {
    latitude: rows.middle,
    longitude: columns.middle,
    scale: Math.min(size.height / height, size.width / width),
  };
}

/**
 * Pixels of a point.
 * @example
 * // toPixel([14, -62], view, size); // the middle of the map
 */
export function toPixel(
  point: Point,
  view: MapView,
  size: MapSize,
): readonly [number, number] {
  return [
    round(size.width / 2 + wrap(point[1] - view.longitude) * across(view)),
    round(size.height / 2 - (point[0] - view.latitude) * view.scale),
  ];
}

/**
 * Point under some pixels.
 * @example
 * // toPoint(380, 213, view, size); // [14, -62]
 */
export function toPoint(x: number, y: number, view: MapView, size: MapSize): Point {
  const latitude = view.latitude + (size.height / 2 - y) / view.scale;
  return [
    between(-89, latitude, 89),
    wrap(view.longitude + (x - size.width / 2) / across(view)),
  ];
}

/**
 * Nearest point that a report writes: 10 minutes for an area, 5 for a position.
 * @example
 * // snap([12.04, -60.1], 'area'); // [12, -60.166…]
 */
export function snap(point: Point, kind: MapLayer['kind']): Point {
  const steps = STEPS[kind];
  return [Math.round(point[0] * steps) / steps, Math.round(point[1] * steps) / steps];
}

/**
 * Point after an arrow key: one step on one axis; the other stays as typed.
 * @param point - Point
 * @param kind - What the point belongs to
 * @param up - 1 for up, -1 for down
 * @param right - 1 for right, -1 for left
 * @example
 * // stepped([12.02, -60], 'area', 0, 1); // [12.02, -59.83…]
 */
export function stepped(
  point: Point,
  kind: MapLayer['kind'],
  up: number,
  right: number,
): Point {
  const next = snap(
    [point[0] + up / STEPS[kind], point[1] + right / STEPS[kind]],
    kind,
  );
  return up === 0 ? [point[0], wrap(next[1])] : [between(-89, next[0], 89), point[1]];
}

/**
 * View that is closer or farther.
 * @example
 * // zoomed(view, 1.5).scale;
 */
export function zoomed(view: MapView, factor: number): MapView {
  return { ...view, scale: between(1.6, view.scale * factor, 400) };
}

/**
 * View after the map was pulled some pixels.
 * @example
 * // pulled(view, 10, 0).longitude < view.longitude; // true
 */
export function pulled(view: MapView, x: number, y: number): MapView {
  return {
    ...view,
    latitude: between(-80, view.latitude + y / view.scale, 80),
    longitude: wrap(view.longitude - x / across(view)),
  };
}

/**
 * Path through some points.
 * @param points - Points
 * @param view - View
 * @param size - Size of the map
 * @param isClosed - Whether the last point joins the first one
 * @example
 * // pathOf([[14, -62], [15, -61]], view, size, false); // 'M380 213L…'
 */
export function pathOf(
  points: readonly Point[],
  view: MapView,
  size: MapSize,
  isClosed: boolean,
): string {
  const pixels = points.map((point) => toPixel(point, view, size).join(' '));
  return pixels.length > 0 ? `M${pixels.join('L')}${isClosed ? 'Z' : ''}` : '';
}

/** One coastline: longitudes and latitudes, and the box around them. */
interface Coast {
  points: [number, number][];
  west: number;
  south: number;
  east: number;
  north: number;
}

let coasts: Coast[] | undefined;

/** Coastlines in degrees; they are read once. */
function readCoasts(): Coast[] {
  coasts ??= COASTLINE.split(';').map((ring) => {
    const unit = ring.startsWith('c') ? 100 : 20;
    const steps = Array.from(ring.matchAll(/-?\d+/g), Number);
    const points: [number, number][] = [];
    let x = 0;
    let y = 0;
    for (let index = 0; index < steps.length; index += 2) {
      x += steps[index] as number;
      y += steps[index + 1] as number;
      points.push([x / unit, y / unit]);
    }
    const longitudes = points.map((point) => point[0]);
    const latitudes = points.map((point) => point[1]);
    return {
      points,
      west: Math.min(...longitudes),
      east: Math.max(...longitudes),
      south: Math.min(...latitudes),
      north: Math.max(...latitudes),
    };
  });
  return coasts;
}

/** Path of one coastline, without points that fall on the same pixel. */
function coastPath(coast: Coast, shift: number, view: MapView, size: MapSize): string {
  let last = '';
  let path = '';
  for (const [longitude, latitude] of coast.points) {
    const x = size.width / 2 + (longitude + shift - view.longitude) * across(view);
    const y = size.height / 2 - (latitude - view.latitude) * view.scale;
    const pixel = `${Math.round(x)} ${Math.round(y)}`;
    if (pixel !== last) {
      path += (path ? 'L' : 'M') + pixel;
      last = pixel;
    }
  }
  return `${path}Z`;
}

/**
 * Path of the land in a view.
 * @example
 * // landPath(view, size).startsWith('M'); // true
 */
export function landPath(view: MapView, size: MapSize): string {
  const height = size.height / 2 / view.scale + 1;
  const width = size.width / 2 / across(view) + 1;
  return readCoasts()
    .filter(
      (coast) =>
        coast.north >= view.latitude - height && coast.south <= view.latitude + height,
    )
    .flatMap((coast) =>
      [-360, 0, 360]
        .filter(
          (shift) =>
            coast.east + shift >= view.longitude - width &&
            coast.west + shift <= view.longitude + width,
        )
        .map((shift) => coastPath(coast, shift, view, size)),
    )
    .join('');
}

/** Stations of the examples, for a sense of place. */
const PLACES: readonly (readonly [string, Point])[] = [
  ['TTPP', [10.595, -61.337]],
  ['TBPB', [13.075, -59.493]],
  ['TLPL', [13.733, -60.953]],
];

/**
 * Stations in a view that is close enough to read their names.
 * @example
 * // placesIn(view, size).map((place) => place.name); // ['TTPP', 'TBPB', 'TLPL']
 */
export function placesIn(
  view: MapView,
  size: MapSize,
): { name: string; x: number; y: number }[] {
  return PLACES.map(([name, point]) => {
    const [x, y] = toPixel(point, view, size);
    return { name, x, y };
  }).filter(
    ({ x, y }) =>
      view.scale > 14 && x > 0 && x < size.width && y > 0 && y < size.height,
  );
}

/**
 * Grid lines, with a name at the edge of the map.
 * @example
 * // const grid: MapGrid = { path: 'M0 40H760', labels: [{ x: 6, y: 36, text: '15°N' }] };
 */
export interface MapGrid {
  path: string;
  labels: { x: number; y: number; text: string }[];
}

/** Degrees between two grid lines, for the height of the map in degrees. */
function gridStep(height: number): number {
  const steps: [number, number][] = [
    [60, 20],
    [30, 10],
    [14, 5],
    [6, 2],
  ];
  return steps.find(([limit]) => height > limit)?.[1] ?? 1;
}

/** Multiples of a step between two values. */
function multiples(from: number, to: number, step: number): number[] {
  const first = Math.ceil(from / step);
  const count = Math.max(0, Math.floor(to / step) - first + 1);
  return Array.from({ length: count }, (_, index) => (first + index) * step);
}

/** Name of a grid line. */
function gridName(degrees: number, letters: string): string {
  const letter = degrees === 0 ? '' : letters.charAt(degrees < 0 ? 1 : 0);
  return `${Math.abs(degrees)}°${letter}`;
}

/**
 * Grid of a view.
 * @example
 * // gridOf(view, size).labels.length > 0; // true
 */
export function gridOf(view: MapView, size: MapSize): MapGrid {
  const height = size.height / view.scale;
  const width = size.width / across(view);
  const step = gridStep(height);
  const grid: MapGrid = { path: '', labels: [] };
  for (const latitude of multiples(
    view.latitude - height / 2,
    view.latitude + height / 2,
    step,
  )) {
    const y = round(size.height / 2 - (latitude - view.latitude) * view.scale);
    grid.path += `M0 ${y}H${size.width}`;
    if (y > 16 && y < size.height - 22) {
      grid.labels.push({ x: 6, y: y - 4, text: gridName(latitude, 'NS') });
    }
  }
  for (const longitude of multiples(
    view.longitude - width / 2,
    view.longitude + width / 2,
    step,
  )) {
    const x = round(size.width / 2 + (longitude - view.longitude) * across(view));
    grid.path += `M${x} 0V${size.height}`;
    if (x > 40 && x < size.width - 40) {
      const text = gridName(wrap(longitude), 'EW');
      grid.labels.push({ x: x + 4, y: size.height - 7, text });
    }
  }
  return grid;
}
