/** Helpers extracted from LiveWorldMap. */

/**
 * World map of cached TAC reports.
 */

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { drawForPlace } from '@metar/live-map-geometry';
import {
  copyOpacity,
  shapePaint,
  shiftLatLng,
  shiftPositions,
  type LivePlace,
} from '@/utils/liveMap';

/**
 * True when two fetches describe the same drawn reports.
 *
 * @param current - Places already on the map
 * @param next - Places just fetched
 * @returns Whether a redraw can be skipped
 * @example
 * const _ = true;
 */
export function placesMatch(current: LivePlace[], next: LivePlace[]): boolean {
  return JSON.stringify(current) === JSON.stringify(next);
}

/**
 * Pin position from the stored report coordinate.
 *
 * @param place - Cached place
 * @returns Latitude and longitude
 * @example
 * const _ = true;
 */
export function pointOf(place: LivePlace): [number, number] {
  return [place.latitude, place.longitude];
}

/**
 * Draw one place as a point, polygon, line, or circle.
 *
 * @param map - Leaflet map
 * @param place - Cached place
 * @param at - Optional nudged station coordinates on the primary copy
 * @param lngOffset - World-copy longitude shift (−360, 0, or 360)
 * @returns The layer that was added
 * @example
 * const _ = true;
 */
export function drawPlace(
  map: L.Map,
  place: LivePlace,
  at?: [number, number],
  lngOffset = 0,
): L.Layer {
  const draw = drawForPlace(place);
  const paint = shapePaint(place.product);
  if (draw.kind === 'polygon') {
    const layer = L.polygon(shiftPositions(draw.positions, lngOffset), paint);
    fitPointerTarget(layer, draw.kind);
    return layer.addTo(map);
  }
  if (draw.kind === 'line') {
    const layer = L.polyline(shiftPositions(draw.positions, lngOffset), {
      color: paint.fillColor,
      weight: 3,
    });
    fitPointerTarget(layer, draw.kind);
    return layer.addTo(map);
  }
  if (draw.kind === 'circle') {
    const layer = L.circle(shiftLatLng(draw.latitude, draw.longitude, lngOffset), {
      ...paint,
      radius: draw.radiusM,
    });
    fitPointerTarget(layer, draw.kind);
    return layer.addTo(map);
  }
  const pointAt = at as [number, number];
  const layer = L.circleMarker(shiftLatLng(pointAt[0], pointAt[1], lngOffset), {
    radius: 6,
    ...paint,
    fillOpacity: copyOpacity(0),
  });
  fitPointerTarget(layer, 'point');
  return layer.addTo(map);
}

import { fitPointerTarget } from '@/utils/liveMapIcaoChip';

export { fitPointerTarget } from '@/utils/liveMapIcaoChip';

/**
 * Pannable map. Every layer starts on.
 * @example
 * const _ = true;
 */
