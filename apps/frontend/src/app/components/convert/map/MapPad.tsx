/**
 * Map for drawing areas and positions. It has its own coastlines, so it works
 * without a connection and asks no service for anything.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import { useRef } from 'react';

import {
  pointAt,
  useMapPad,
  type MapPad as Pad,
  type MapPadProps,
} from '@/hooks/useMapPad';
import {
  addShapeLabel,
  cornerCount,
  HAZARD_COPY,
  mapLabel,
} from '@/utils/convertHazardCopy';
import {
  middleOf,
  SHAPES,
  shapeAt,
  withCorner,
  type ShapeKind,
} from '@/utils/mapMarks';
import { gridOf, landPath, pathOf, placesIn, pulled, zoomed } from '@/utils/mapView';
import { isCrossed } from '@/utils/tacForm/corners';
import type { MapLayer } from '@/utils/tacForm/layers';
import { MapHandles } from './MapHandles';

const ZOOM = 1.5;
const PAN_STEP = 40;
const MANY_CORNERS = 7;

/** Buttons for the layer to draw. */
function LayerTabs({ pad }: { pad: Pad }) {
  return (
    <div role="group" aria-label={HAZARD_COPY.whatToDraw} className="tf-map__tabs">
      {pad.layers.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          className="wp-seg"
          aria-pressed={id === pad.active.id}
          onClick={() => {
            pad.setChosen(null);
            pad.onPick(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** One shape that can be dragged onto the map, or added with the keyboard. */
function ShapeButton({ pad, kind }: { pad: Pad; kind: ShapeKind }) {
  const label = kind === 'point' ? pad.active.label : SHAPES[kind].label;
  const { latitude, longitude } = pad.view;
  const addInMiddle = () => pad.place(kind, [latitude, longitude]);
  return (
    <button
      type="button"
      className="tf-map__shape"
      aria-label={addShapeLabel(label)}
      onPointerDown={(event) =>
        pad.startDrag(event, {
          onMove: (now) =>
            pad.setGhost(now.isInside ? { kind, at: pointAt(pad, now) } : null),
          onEnd: (now, hasMoved) => {
            pad.setGhost(null);
            if (!hasMoved) {
              addInMiddle();
            } else if (now.isInside) {
              pad.place(kind, pointAt(pad, now));
            }
          },
        })
      }
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          addInMiddle();
        }
      }}
    >
      <svg width="24" height="18" viewBox="0 0 24 18" aria-hidden="true">
        <path className="tf-map__icon" d={SHAPES[kind].icon} />
      </svg>
      {label}
    </button>
  );
}

/** Shapes to add, Undo and Clear. */
function Palette({ pad }: { pad: Pad }) {
  const { kind, points } = pad.active;
  const shapes: ShapeKind[] = kind === 'area' ? ['four', 'three', 'band'] : ['point'];
  const canAdd = kind === 'area' || points.length === 0;
  return (
    <div className="tf-map__palette">
      {canAdd ? <span>{HAZARD_COPY.dragOnto}</span> : null}
      {(canAdd ? shapes : []).map((shape) => (
        <ShapeButton key={shape} pad={pad} kind={shape} />
      ))}
      <span className="tf-map__end">
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          aria-label={HAZARD_COPY.undoDrawing}
          disabled={!pad.canUndo}
          onClick={() => {
            pad.setChosen(null);
            pad.onUndo();
          }}
        >
          {HAZARD_COPY.undo}
        </button>
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          aria-label={HAZARD_COPY.clearDrawing}
          disabled={points.length === 0}
          onClick={() => {
            pad.onStart();
            pad.onPoints(pad.active.id, []);
            pad.setChosen(null);
          }}
        >
          {HAZARD_COPY.clear}
        </button>
      </span>
    </div>
  );
}

/** Drawings of the other layers, and the track between positions. */
function OtherLayers({ pad }: { pad: Pad }) {
  const { view, size } = pad;
  const track = pad.layers.filter((one) => one.isTrack).flatMap((one) => one.points);
  const others = pad.layers.filter(
    (one) => one.id !== pad.active.id && one.points.length > 0,
  );
  const drawing = (layer: MapLayer, x: number, y: number) =>
    layer.kind === 'area'
      ? pathOf(layer.points, view, size, true)
      : `M${x - 6} ${y}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z`;
  return (
    <>
      <path className="tf-map__track" d={pathOf(track, view, size, false)} />
      {others.map((layer) => {
        const [x, y] = middleOf(layer.points, view, size);
        return (
          // The buttons above the map do the same for the keyboard.
          <g
            key={layer.id}
            className="tf-map__other"
            data-testid="map-other"
            onPointerDown={(event) => {
              event.stopPropagation();
              pad.setChosen(null);
              pad.onPick(layer.id);
            }}
          >
            <path d={drawing(layer, x, y)} />
            <text x={x} y={layer.kind === 'area' ? y : y - 12}>
              {layer.label}
            </text>
          </g>
        );
      })}
    </>
  );
}

/** What to do next, or what is wrong with the drawing. */
function hintOf({ kind, points, ring }: MapLayer): string {
  if (kind === 'point') {
    const hint = ring > 0 ? HAZARD_COPY.dragDotOrRing : HAZARD_COPY.dragDot;
    return points.length > 0 ? hint : HAZARD_COPY.dragPosition;
  }
  if (isCrossed(points)) {
    return HAZARD_COPY.crossing;
  }
  if (points.length < 3) {
    return HAZARD_COPY.dragShape;
  }
  const isMany = points.length > MANY_CORNERS;
  const next = isMany ? HAZARD_COPY.manyCorners : HAZARD_COPY.dragCorner;
  return `${cornerCount(points.length)}. ${next}`;
}

/** Hint below the map, and the buttons for the chosen corner. */
function Foot({ pad }: { pad: Pad }) {
  const { active, chosen } = pad;
  const { id, kind, points } = active;
  const isArea = kind === 'area';
  const change = (next: MapLayer['points'], now: number | null) => {
    pad.onStart();
    pad.onPoints(id, next);
    pad.setChosen(now);
  };
  return (
    <div className="tf-map__foot">
      <span
        role="status"
        className={isArea && isCrossed(points) ? 'tf-map__hint--error' : ''}
      >
        {hintOf(active)}
      </span>
      {isArea && chosen !== null && points.length > 2 ? (
        <span>
          <button
            type="button"
            className="wp-btn wp-btn--ghost"
            onClick={() => change(withCorner(points, chosen), chosen + 1)}
          >
            {HAZARD_COPY.addCorner}
          </button>
          {points.length > 3 ? (
            <button
              type="button"
              className="wp-btn wp-btn--ghost"
              onClick={() =>
                change(
                  points.filter((_, index) => index !== chosen),
                  null,
                )
              }
            >
              {HAZARD_COPY.removeCorner}
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/** Zoom buttons. */
function Zoom({ pad }: { pad: Pad }) {
  return (
    <div className="tf-map__zoom">
      <button
        type="button"
        aria-label={HAZARD_COPY.zoomIn}
        onClick={() => pad.setView(zoomed(pad.view, ZOOM))}
      >
        +
      </button>
      <button
        type="button"
        aria-label={HAZARD_COPY.zoomOut}
        onClick={() => pad.setView(zoomed(pad.view, 1 / ZOOM))}
      >
        −
      </button>
      <button
        type="button"
        aria-label={HAZARD_COPY.fit}
        title={HAZARD_COPY.fit}
        onClick={() => pad.setView(null)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
          />
        </svg>
      </button>
    </div>
  );
}

/**
 * Map with the drawing of a report.
 * @example
 * // <MapPad layers={layersOf('SIGMET', form)} activeId="area" … />
 */
export function MapPad(props: MapPadProps) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pad = useMapPad(box, svg, props);
  const { view, size, ghost } = pad;
  const grid = gridOf(view, size);
  return (
    <div ref={box} className="tf-map" data-testid="map-pad">
      {pad.layers.length > 1 ? <LayerTabs pad={pad} /> : null}
      <Palette pad={pad} />
      <div className="tf-map__frame">
        <svg
          ref={svg}
          className="tf-map__svg"
          viewBox={`0 0 ${size.width} ${size.height}`}
          tabIndex={0}
          role="group"
          aria-label={mapLabel(pad.active.label)}
          onPointerDown={pad.pan}
          onKeyDown={(event) =>
            pad.onArrows(event, (up, right) =>
              pad.setView(pulled(view, -right * PAN_STEP, up * PAN_STEP)),
            )
          }
        >
          <path className="tf-map__land" d={landPath(view, size)} />
          <path className="tf-map__grid" d={grid.path} />
          {grid.labels.map(({ x, y, text }) => (
            <text key={`${x} ${y}`} className="tf-map__degrees" x={x} y={y}>
              {text}
            </text>
          ))}
          {placesIn(view, size).map(({ name, x, y }) => (
            <g key={name} className="tf-map__place">
              <rect x={x - 3} y={y - 3} width="6" height="6" />
              <text x={x + 7} y={y + 4}>
                {name}
              </text>
            </g>
          ))}
          <OtherLayers pad={pad} />
          <MapHandles pad={pad} />
          {ghost ? (
            <path
              className="tf-map__ghost"
              data-testid="map-ghost"
              d={
                ghost.kind === 'point'
                  ? pathOf([ghost.at, ghost.at], view, size, true)
                  : pathOf(shapeAt(ghost.kind, ghost.at, view, size), view, size, true)
              }
            />
          ) : null}
        </svg>
        <Zoom pad={pad} />
      </div>
      <Foot pad={pad} />
    </div>
  );
}
