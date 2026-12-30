/**
 * Parts of the drawing that can be moved: the corners, the whole area, the
 * movement arrow, and the size of the cloud.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import type { KeyboardEvent, ReactNode } from 'react';

import { pointAt, type MapPad } from '@/hooks/useMapPad';
import {
  cornerLabel,
  HAZARD_COPY,
  motionLabel,
  positionLabel,
  ringLabel,
} from '@/utils/convertHazardCopy';
import {
  arrowOf,
  middleOf,
  pulledMotion,
  pulledRing,
  ringMiles,
  ringPoints,
  turnedMotion,
  withCorner,
} from '@/utils/mapMarks';
import { pathOf, snap, stepped, toPixel } from '@/utils/mapView';
import { isCrossed, wrap, writePoint, type Point } from '@/utils/tacForm/corners';

/** Fewest pixels between two corners for a dot between them. */
const ROOM_FOR_DOT = 56;

/** The points of the active layer with one point changed. */
function withPoint(points: Point[], index: number, point: Point): Point[] {
  return points.map((old, place) => (place === index ? point : old));
}

/** One corner, or the position of a layer. */
function Dot({ pad, index }: { pad: MapPad; index: number }) {
  const { active, chosen } = pad;
  const { id, kind, points } = active;
  const point = points[index] as Point;
  const [x, y] = toPixel(point, pad.view, pad.size);
  const put = (next: Point) => pad.onPoints(id, withPoint(points, index, next));
  const position = writePoint(point);
  const onKeyDown = (event: KeyboardEvent) => {
    const isDelete = event.key === 'Delete' || event.key === 'Backspace';
    if (isDelete && kind === 'area' && points.length > 3) {
      event.preventDefault();
      pad.onStart();
      pad.onPoints(
        id,
        points.filter((_, place) => place !== index),
      );
      pad.setChosen(null);
      return;
    }
    pad.onArrows(event, (up, right) => {
      pad.onStart();
      pad.setChosen(index);
      put(stepped(point, kind, up, right));
    });
  };
  return (
    <g
      className="tf-map__handle"
      tabIndex={0}
      role="button"
      aria-label={
        kind === 'area'
          ? cornerLabel(index + 1, position)
          : positionLabel(active.label, position)
      }
      aria-pressed={chosen === index}
      onPointerDown={(event) => {
        pad.onStart();
        pad.setChosen(index);
        pad.startDrag(event, { onMove: (now) => put(snap(pointAt(pad, now), kind)) });
      }}
      onKeyDown={onKeyDown}
    >
      <circle cx={x} cy={y} r={20} fill="transparent" />
      <circle
        className={`tf-map__dot tf-map__dot--${kind}`}
        cx={x}
        cy={y}
        r={kind === 'area' ? 7 : 9}
      />
    </g>
  );
}

/** Small dots between the corners: a pull adds a corner. */
function Between({ pad }: { pad: MapPad }) {
  const { id, points } = pad.active;
  const dots = points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length] as Point;
    const [ax, ay] = toPixel(point, pad.view, pad.size);
    const [bx, by] = toPixel(next, pad.view, pad.size);
    const isFar = Math.hypot(ax - bx, ay - by) > ROOM_FOR_DOT;
    return isFar ? [{ index, x: (ax + bx) / 2, y: (ay + by) / 2 }] : [];
  });
  return dots.map(({ index, x, y }) => (
    <g
      key={index}
      className="tf-map__handle"
      data-testid="map-between"
      onPointerDown={(event) => {
        pad.onStart();
        pad.setChosen(index + 1);
        pad.startDrag(event, {
          onMove: (now) => {
            const added = snap(pointAt(pad, now), 'area');
            pad.onPoints(id, withCorner(points, index, added));
          },
        });
      }}
    >
      <circle cx={x} cy={y} r={14} fill="transparent" />
      <circle className="tf-map__between" cx={x} cy={y} r={5} />
    </g>
  ));
}

/** The area itself: it moves as a whole. */
function Area({ pad }: { pad: MapPad }) {
  const { id, points } = pad.active;
  const shift = (up: number, right: number) => {
    const [latitude, longitude] = snap([up, right], 'area');
    pad.onPoints(
      id,
      points.map((point) => [point[0] + latitude, wrap(point[1] + longitude)] as const),
    );
  };
  return (
    <path
      className={`tf-map__area tf-map__handle ${isCrossed(points) ? 'tf-map__area--error' : ''}`}
      d={pathOf(points, pad.view, pad.size, points.length > 2)}
      tabIndex={0}
      role="button"
      aria-label={HAZARD_COPY.moveArea}
      onPointerDown={(event) => {
        pad.onStart();
        pad.setChosen(null);
        pad.startDrag(event, {
          onMove: (now, start) => {
            const from = pointAt(pad, start);
            const to = pointAt(pad, now);
            shift(to[0] - from[0], wrap(to[1] - from[1]));
          },
        });
      }}
      onKeyDown={(event) =>
        pad.onArrows(event, (up, right) => {
          pad.onStart();
          shift(up / 6, right / 6);
        })
      }
    />
  );
}

/** Arrow from the middle of an area: its direction and speed. */
function MotionHandle({ pad }: { pad: MapPad }) {
  const { active } = pad;
  const middle = middleOf(active.points, pad.view, pad.size);
  const arrow = arrowOf(active.motion, middle);
  const { motion } = active;
  const words = motion?.knots ? `${motion.direction} ${motion.knots}` : '';
  const idle = motion ? HAZARD_COPY.still : HAZARD_COPY.pullArrow;
  return (
    <>
      <path className="tf-map__arrow" d={arrow.line} />
      <g
        className="tf-map__handle"
        tabIndex={0}
        role="button"
        aria-label={motionLabel(words || idle.toLowerCase())}
        onPointerDown={(event) => {
          pad.onStart();
          pad.startDrag(event, {
            onMove: (now) =>
              pad.onMotion(
                active.id,
                pulledMotion(active, now.x - middle[0], now.y - middle[1]),
              ),
          });
        }}
        onKeyDown={(event) =>
          pad.onArrows(event, (up, right) => {
            pad.onStart();
            pad.onMotion(active.id, turnedMotion(active, up, right));
          })
        }
      >
        <circle cx={arrow.tip[0]} cy={arrow.tip[1]} r={20} fill="transparent" />
        <path className="tf-map__head" d={arrow.head} />
      </g>
      <text className="tf-map__words" x={arrow.label[0]} y={arrow.label[1]}>
        {words ? `${words} kt` : idle}
      </text>
    </>
  );
}

/** Circle around a cyclone, with a handle for its size. */
function Ring({ pad, centre }: { pad: MapPad; centre: Point }) {
  const { ring } = pad.active;
  const points = ringPoints(centre, ring);
  const [x, y] = toPixel(points[12] as Point, pad.view, pad.size);
  return (
    <>
      <path className="tf-map__ring" d={pathOf(points, pad.view, pad.size, true)} />
      <g
        className="tf-map__handle"
        tabIndex={0}
        role="button"
        aria-label={ringLabel(ring)}
        onPointerDown={(event) => {
          pad.onStart();
          pad.startDrag(event, {
            onMove: (now) =>
              pad.onRing(pulledRing(centre, now.x, now.y, pad.view, pad.size)),
          });
        }}
        onKeyDown={(event) =>
          pad.onArrows(event, (up, right) => {
            pad.onStart();
            pad.onRing(ringMiles(ring + (up + right) * 10));
          })
        }
      >
        <circle cx={x} cy={y} r={22} fill="transparent" />
        <circle className="tf-map__dot tf-map__dot--area" cx={x} cy={y} r={7} />
      </g>
      <text className="tf-map__words tf-map__words--side" x={x + 12} y={y - 10}>
        {ring} NM
      </text>
    </>
  );
}

/** Position of the chosen corner, near it. */
function ChosenName({ pad, point }: { pad: MapPad; point: Point }) {
  const [x, y] = toPixel(point, pad.view, pad.size);
  const middle = Math.max(60, Math.min(pad.size.width - 60, x));
  return (
    <text className="tf-map__words" x={middle} y={y < 34 ? y + 28 : y - 16}>
      {writePoint(point)}
    </text>
  );
}

/** Drawing of the active layer. */
function drawingOf(pad: MapPad): ReactNode {
  const { kind, points, ring, directions } = pad.active;
  const first = points[0];
  if (kind === 'point') {
    return first && ring > 0 ? <Ring pad={pad} centre={first} /> : null;
  }
  const isArea = points.length > 2;
  return (
    <>
      {points.length > 1 ? <Area pad={pad} /> : null}
      {isArea && !pad.isDragging ? <Between pad={pad} /> : null}
      {isArea && directions > 0 ? <MotionHandle pad={pad} /> : null}
    </>
  );
}

/**
 * Drawing of the active layer, with everything that can be moved.
 * @example
 * // <MapHandles pad={pad} />
 */
export function MapHandles({ pad }: { pad: MapPad }) {
  const { points } = pad.active;
  const chosen = pad.chosen === null ? undefined : points[pad.chosen];
  return (
    <>
      {drawingOf(pad)}
      {points.map((_, index) => (
        <Dot key={index} pad={pad} index={index} />
      ))}
      {chosen ? <ChosenName pad={pad} point={chosen} /> : null}
    </>
  );
}
