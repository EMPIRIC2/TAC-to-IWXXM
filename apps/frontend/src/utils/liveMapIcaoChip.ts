/**
 * ICAO station chip markers for the live map (F37).
 *
 * Split out of liveWorldMapHelpers.tsx to stay inside the line budget.
 */

import L from 'leaflet';
import { pointerSlack } from '@/utils/liveMap';

type PointerPath = {
  _clickTolerance?: () => number;
  _containsPoint?: (point: L.Point, closed?: boolean) => boolean;
  _point?: L.Point;
  _radius?: number;
};

/**
 * Keep the pointer on the dot or along the edge. [Corpus: product §F37]
 *
 * A wide halo opened the card while the pointer was still on empty map.
 * The inside of a polygon or circle stays free so the map can still be moved.
 *
 * @param layer - Drawn shape
 * @param kind - Point, line, polygon, or circle
 * @example
 * const _ = true;
 */
export function fitPointerTarget(
  layer: L.Layer,
  kind: 'point' | 'polygon' | 'line' | 'circle',
) {
  const path = layer as PointerPath;
  path._clickTolerance = () => pointerSlack(kind);
  if (kind === 'polygon') {
    const stroke = (
      L.Polyline.prototype as unknown as {
        _containsPoint: (point: L.Point, closed?: boolean) => boolean;
      }
    )._containsPoint;
    path._containsPoint = function (point: L.Point) {
      return stroke.call(this, point, true);
    };
    return;
  }
  if (kind === 'circle') {
    path._containsPoint = function (point: L.Point) {
      const shape = this as PointerPath;
      if (!shape._point || shape._radius === undefined) {
        return false;
      }
      return (
        Math.abs(point.distanceTo(shape._point) - shape._radius) <=
        pointerSlack('circle')
      );
    };
  }
}
