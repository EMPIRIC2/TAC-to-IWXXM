/**
 * TC-UFB-059 — geometry of the drawing map: degrees and pixels, coastlines,
 * grid, shapes, movement and cloud size.
 * [Corpus: tests TC-UFB-059] [Corpus: fr FR-110]
 */
import { describe, expect, it } from 'vitest';

import {
  arrowOf,
  pulledMotion,
  pulledRing,
  ringMiles,
  ringPoints,
  shapeAt,
  turnedMotion,
  withCorner,
} from './mapMarks';
import {
  fitView,
  gridOf,
  landPath,
  pathOf,
  placesIn,
  pulled,
  sizeFor,
  snap,
  stepped,
  toPixel,
  toPoint,
  zoomed,
} from './mapView';
import type { Point } from './tacForm/corners';
import type { MapLayer, Motion } from './tacForm/layers';

const SIZE = sizeFor(760);
const HOME = fitView([], SIZE);
const layer = (points: Point[], extra: Partial<MapLayer> = {}): MapLayer => ({
  id: 'area',
  label: 'Area',
  kind: 'area',
  points,
  motion: null,
  directions: 16,
  ring: 0,
  isTrack: false,
  ...extra,
});
const isInside = ([x, y]: readonly [number, number]) =>
  x >= 0 && x <= SIZE.width && y >= 0 && y <= SIZE.height;

describe('AC18 view', () => {
  it.each([
    [320, 300],
    [760, 426],
    [1200, 480],
  ])('is %d wide and %d high', (width, height) => {
    expect(sizeFor(width)).toEqual({ width, height });
  });

  it('starts at the eastern Caribbean', () => {
    expect(HOME).toMatchObject({ latitude: 14, longitude: -62 });
    expect(placesIn(HOME, SIZE).map((place) => place.name)).toEqual([
      'TTPP',
      'TBPB',
      'TLPL',
    ]);
    expect(placesIn(zoomed(HOME, 0.2), SIZE)).toEqual([]);
  });

  it.each([
    [
      'a small area',
      [
        [12, -60],
        [12.1, -60],
        [12, -59.9],
      ],
    ],
    [
      'a wide area',
      [
        [-10, -60],
        [40, 20],
        [0, 60],
      ],
    ],
    [
      'an area over 180 degrees',
      [
        [50, 175],
        [55, -170],
        [45, -175],
      ],
    ],
  ] as [string, Point[]][])('fits %s', (_, points) => {
    const view = fitView([layer(points)], SIZE);
    for (const point of points) {
      expect(isInside(toPixel(point, view, SIZE))).toBe(true);
    }
  });

  it('fits the ring of a cyclone', () => {
    const cyclone = layer([[27, -73]], { kind: 'point', ring: 250 });
    const view = fitView([cyclone], SIZE);
    for (const point of ringPoints([27, -73], 250)) {
      expect(isInside(toPixel(point, view, SIZE))).toBe(true);
    }
  });

  it('gives the same point back', () => {
    const [x, y] = toPixel([12.5, -60.5], HOME, SIZE);
    const point = toPoint(x, y, HOME, SIZE);
    expect(point[0]).toBeCloseTo(12.5, 1);
    expect(point[1]).toBeCloseTo(-60.5, 1);
  });

  it('zooms within limits, and moves', () => {
    expect(zoomed(HOME, 1.5).scale).toBeCloseTo(HOME.scale * 1.5);
    expect(zoomed(HOME, 1e6).scale).toBe(400);
    expect(zoomed(HOME, 1e-6).scale).toBe(1.6);
    expect(pulled(HOME, 40, 0).longitude).toBeLessThan(-62);
    expect(pulled(HOME, 0, 1e6).latitude).toBe(80);
  });
});

describe('AC19 steps', () => {
  it('goes to whole steps', () => {
    expect(snap([12.04, -60.1], 'area')).toEqual([12, -361 / 6]);
    expect(snap([12.04, -60.1], 'point')).toEqual([12, -721 / 12]);
  });

  it('changes one axis for one key', () => {
    expect(stepped([12.1, -60.1], 'area', 1, 0)).toEqual([74 / 6, -60.1]);
    expect(stepped([12.1, 179.95], 'point', 0, 1)).toEqual([12.1, -180]);
    expect(stepped([89, 0], 'area', 1, 0)[0]).toBe(89);
  });
});

describe('AC18 land and grid', () => {
  it('draws the land in view, also over 180 degrees', () => {
    expect(landPath(HOME, SIZE)).toMatch(/^M-?\d+ -?\d+L/);
    const pacific = { latitude: 65, longitude: 179, scale: 20 };
    expect(landPath(pacific, SIZE)).toMatch(/^M/);
  });

  it.each([
    [2, '40°N'],
    [8, '10°N'],
    [20, '15°N'],
    [40, '14°N'],
    [100, '14°N'],
  ])('names the grid at %d pixels for a degree', (scale, name) => {
    const texts = gridOf({ ...HOME, scale }, SIZE).labels.map((label) => label.text);
    expect(texts).toContain(name);
    expect(texts.some((text) => text.endsWith('W'))).toBe(true);
  });

  it('names the equator and the south', () => {
    const view = { latitude: 0, longitude: 0, scale: 60 };
    const texts = gridOf(view, SIZE).labels.map((label) => label.text);
    expect(texts).toEqual(expect.arrayContaining(['0°', '2°S', '2°E']));
  });
});

describe('AC18 shapes', () => {
  it.each([
    ['four', 4],
    ['three', 3],
    ['band', 4],
    ['point', 1],
  ] as const)('puts %s on the map', (kind, count) => {
    const points = shapeAt(kind, [12, -60], HOME, SIZE);
    expect(points).toHaveLength(count);
    expect(points.every((point) => isInside(toPixel(point, HOME, SIZE)))).toBe(true);
  });

  it('draws a path only for points', () => {
    expect(pathOf([], HOME, SIZE, true)).toBe('');
    expect(pathOf([[14, -62]], HOME, SIZE, false)).toBe('M380 213');
  });

  it('adds a corner in the middle of an edge, or at a place', () => {
    const area: Point[] = [
      [12, -60],
      [14, -58],
      [12, -56],
    ];
    expect(withCorner(area, 0)[1]).toEqual([13, -59]);
    expect(withCorner(area, 2)[3]).toEqual([12, -58]);
    expect(withCorner(area, 1, [15, -57])).toHaveLength(4);
    const far: Point[] = [
      [0, 179],
      [0, -179],
      [2, 180],
    ];
    expect(withCorner(far, 0)[1]).toEqual([0, -180]);
  });
});

describe('AC18 AC19 movement', () => {
  const eight = layer([], { directions: 8 });

  it('draws an arrow for a speed, and a round handle without one', () => {
    expect(arrowOf({ direction: 'E', knots: 10 }, [100, 100])).toMatchObject({
      line: 'M100 100L144 100',
      tip: [144, 100],
      label: [144, 126],
    });
    expect(arrowOf({ direction: 'N', knots: 10 }, [100, 100]).label[1]).toBe(36);
    for (const motion of [null, { direction: 'E', knots: 0 }]) {
      expect(arrowOf(motion, [100, 100])).toMatchObject({ line: '', tip: [100, 100] });
    }
  });

  it.each([
    [44, 0, 'E', 10],
    [0, -29, 'N', 5],
    [-1000, 0, 'W', 60],
    [3, 0, 'E', 0],
  ])('reads a pull of %d, %d', (x, y, direction, knots) => {
    expect(pulledMotion(layer([]), x, y)).toEqual({ direction, knots });
  });

  it('keeps to eight directions when the report has only those', () => {
    expect(pulledMotion(layer([]), 20, -48).direction).toBe('NNE');
    expect(pulledMotion(eight, 20, -48).direction).toMatch(/^(N|NE)$/);
  });

  it.each([
    [{ direction: 'W', knots: 10 }, 1, 0, { direction: 'W', knots: 15 }],
    [{ direction: 'W', knots: 0 }, -1, 0, { direction: 'W', knots: 0 }],
    [{ direction: 'N', knots: 10 }, 0, -1, { direction: 'NNW', knots: 10 }],
    [null, 0, 1, { direction: 'NNE', knots: 5 }],
  ] as [Motion | null, number, number, Motion][])(
    'turns or speeds up %j',
    (motion, up, right, wanted) => {
      expect(turnedMotion(layer([], { motion }), up, right)).toEqual(wanted);
    },
  );

  it('turns by two steps with eight directions', () => {
    const motion = { direction: 'N', knots: 5 };
    expect(turnedMotion({ ...eight, motion }, 0, 1).direction).toBe('NE');
  });
});

describe('AC18 size of a cloud', () => {
  it('stays between 10 and 600 in steps of 10', () => {
    expect([ringMiles(1), ringMiles(254), ringMiles(9999)]).toEqual([10, 250, 600]);
  });

  it('reads the handle back', () => {
    const view = fitView([layer([[27, -73]], { ring: 250 })], SIZE);
    const [x, y] = toPixel(ringPoints([27, -73], 250)[12] as Point, view, SIZE);
    expect(pulledRing([27, -73], x, y, view, SIZE)).toBe(250);
  });
});
