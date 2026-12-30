/**
 * State of the drawing map: its size and view, the chosen corner, and one drag
 * at a time. The points themselves live in the report text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

import {
  fitView,
  pulled,
  sizeFor,
  toPoint,
  type MapSize,
  type MapView,
} from '@/utils/mapView';
import { shapeAt, type ShapeKind } from '@/utils/mapMarks';
import type { Point } from '@/utils/tacForm/corners';
import type { MapLayer, Motion } from '@/utils/tacForm/layers';

/** Pixels that a pointer must move before it is a drag. */
const DRAG_START = 4;

/**
 * Props for the map; every change goes to the report text.
 * @example
 * // const props: MapPadProps = { layers, activeId: 'area', … };
 */
export interface MapPadProps {
  layers: MapLayer[];
  activeId: string;
  canUndo: boolean;
  onPick: (id: string) => void;
  /** Runs before the first change of a drag or a key. */
  onStart: () => void;
  onPoints: (id: string, points: Point[]) => void;
  onMotion: (id: string, motion: Motion) => void;
  onRing: (miles: number) => void;
  onUndo: () => void;
}

/**
 * Pointer on the map, in pixels of the map.
 * @example
 * // const place: MapPlace = { x: 380, y: 213, isInside: true };
 */
export interface MapPlace {
  x: number;
  y: number;
  isInside: boolean;
}

/**
 * What one drag does.
 * @example
 * // const drag: MapDrag = { onMove: (now) => setGhost(now) };
 */
export interface MapDrag {
  onMove: (now: MapPlace, start: MapPlace) => void;
  onEnd?: (now: MapPlace, hasMoved: boolean) => void;
}

/**
 * Shape that follows the pointer.
 * @example
 * // const ghost: MapGhost = { kind: 'band', at: [12, -60] };
 */
export interface MapGhost {
  kind: ShapeKind;
  at: Point;
}

/**
 * What the parts of the map get.
 * @example
 * // const pad: MapPad = useMapPad(box, svg, props);
 */
export interface MapPad extends MapPadProps {
  size: MapSize;
  view: MapView;
  active: MapLayer;
  /** Chosen corner, or null. */
  chosen: number | null;
  ghost: MapGhost | null;
  isDragging: boolean;
  setView: (view: MapView | null) => void;
  setChosen: (index: number | null) => void;
  setGhost: (ghost: MapGhost | null) => void;
  startDrag: (event: ReactPointerEvent<Element>, drag: MapDrag) => void;
  /** Run an action for an arrow key: 1 or -1 up, and 1 or -1 to the right. */
  onArrows: (event: KeyboardEvent, action: (up: number, right: number) => void) => void;
  /** Put a shape on the map in place of the drawing. */
  place: (kind: ShapeKind, at: Point) => void;
  pan: (event: ReactPointerEvent<Element>) => void;
}

const ARROWS: Record<string, readonly [number, number] | undefined> = {
  ArrowUp: [1, 0],
  ArrowDown: [-1, 0],
  ArrowRight: [0, 1],
  ArrowLeft: [0, -1],
};

/** Width of the box that holds the map. */
function useWidth(box: RefObject<HTMLElement>): number {
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const node = box.current as HTMLElement;
    const measure = () => setWidth((now) => node.offsetWidth || now);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, [box]);
  return width;
}

/** Place of a pointer on the map. */
function placeOf(
  event: { clientX: number; clientY: number },
  svg: SVGSVGElement,
  size: MapSize,
): MapPlace {
  const box = svg.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * size.width;
  const y = ((event.clientY - box.top) / box.height) * size.height;
  const isInside = x >= 0 && x <= size.width && y >= 0 && y <= size.height;
  return { x, y, isInside };
}

/** One drag at a time: it follows the pointer everywhere until it is let go. */
function useDrag(svg: RefObject<SVGSVGElement>, size: MapSize) {
  const stop = useRef<() => void>(() => undefined);
  const [isDragging, setIsDragging] = useState(false);
  useEffect(() => () => stop.current(), []);

  const startDrag = (event: ReactPointerEvent<Element>, drag: MapDrag) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    stop.current();
    const map = svg.current as SVGSVGElement;
    const start = placeOf(event, map, size);
    let hasMoved = false;
    const onMove = (next: PointerEvent) => {
      const now = placeOf(next, map, size);
      hasMoved ||= Math.hypot(now.x - start.x, now.y - start.y) >= DRAG_START;
      if (hasMoved) {
        drag.onMove(now, start);
      }
    };
    const onUp = (next: PointerEvent) => {
      stop.current();
      drag.onEnd?.(placeOf(next, map, size), hasMoved);
    };
    stop.current = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      setIsDragging(false);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    setIsDragging(true);
    (event.currentTarget as SVGElement).focus({ preventScroll: true });
  };
  return { isDragging, startDrag };
}

/**
 * State and actions of the map.
 * @param box - Element with the width of the map
 * @param svg - The map
 * @param props - Layers, and what gets each change
 * @example
 * // const pad = useMapPad(box, svg, props);
 */
export function useMapPad(
  box: RefObject<HTMLElement>,
  svg: RefObject<SVGSVGElement>,
  props: MapPadProps,
): MapPad {
  const size = sizeFor(useWidth(box));
  const [ownView, setView] = useState<MapView | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [ghost, setGhost] = useState<MapGhost | null>(null);
  const drag = useDrag(svg, size);
  const view = ownView ?? fitView(props.layers, size);
  const active = props.layers.find(({ id }) => id === props.activeId) as MapLayer;

  // The map stays still under the pointer and the keys.
  const startDrag: MapPad['startDrag'] = (event, action) => {
    setView(view);
    drag.startDrag(event, action);
  };
  const onArrows: MapPad['onArrows'] = (event, action) => {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      event.stopPropagation();
      setView(view);
      action(...arrow);
    }
  };
  const place = (kind: ShapeKind, at: Point) => {
    props.onStart();
    props.onPoints(active.id, shapeAt(kind, at, view, size));
    setGhost(null);
    setChosen(kind === 'point' ? 0 : null);
  };
  const pan: MapPad['pan'] = (event) => {
    setChosen(null);
    // A finger on the map scrolls the page.
    if (event.pointerType !== 'touch') {
      startDrag(event, {
        onMove: (now, start) => setView(pulled(view, now.x - start.x, now.y - start.y)),
      });
    }
  };
  return {
    ...props,
    size,
    view,
    active,
    chosen: chosen !== null && active.points[chosen] ? chosen : null,
    ghost,
    isDragging: drag.isDragging,
    setView,
    setChosen,
    setGhost,
    startDrag,
    onArrows,
    place,
    pan,
  };
}

/**
 * Point under a place on the map.
 * @example
 * // pointAt(pad, { x: 380, y: 213, isInside: true });
 */
export function pointAt(pad: Pick<MapPad, 'view' | 'size'>, place: MapPlace): Point {
  return toPoint(place.x, place.y, pad.view, pad.size);
}
