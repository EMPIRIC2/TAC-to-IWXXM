/**
 * ICAO station chip markers for the live map (F37).
 *
 * Split out of liveWorldMapHelpers.tsx to stay inside the line budget.
 */

import L from 'leaflet';
import { pointerSlack, shiftLatLng } from '@/utils/liveMap';
import {
  icaoChipPalette,
  icaoMarkerHtml,
  icaoMarkerIconSize,
} from '@/utils/liveMapIcaoMarker';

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

/**
 * Draw an ICAO-labeled station marker (Stations map mode).
 *
 * @param map - Leaflet map
 * @param icao - Station id
 * @param at - Latitude and longitude
 * @param lngOffset - World-copy longitude shift
 * @param grade - Health overlay grade, or null when the overlay is off
 * @example
 * const _ = true;
 */
export function drawStationIcaoMarker(
  map: L.Map,
  icao: string,
  at: [number, number],
  lngOffset = 0,
  grade: string | null = null,
): L.Marker {
  const size = icaoMarkerIconSize(icao);
  const marker = L.marker(shiftLatLng(at[0], at[1], lngOffset), {
    icon: L.divIcon({
      className: 'live-map-icao-marker',
      html: icaoMarkerHtml(icao, false, lngOffset, grade),
      iconSize: size,
      iconAnchor: [size[0] / 2, size[1] / 2],
    }),
  });
  fitPointerTarget(marker, 'point');
  return marker.addTo(map);
}

/**
 * Update ICAO marker hover styling.
 *
 * @param layer - Marker layer
 * @param icao - Station id
 * @param on - Hover state
 * @param grade - Health overlay grade for a chip that is not on the map yet
 * @example
 * const _ = true;
 */
export function paintStationIcaoHover(
  layer: L.Layer,
  icao: string,
  on: boolean,
  grade: string | null = null,
) {
  const marker = layer as L.Marker;
  const pill = marker
    .getElement?.()
    ?.querySelector<HTMLElement>('[data-testid="live-map-icao-chip"]');
  if (pill) {
    // Restyle in place: swapping the icon mid-gesture drops the click.
    const { bg, border } = icaoChipPalette(on, pill.dataset.grade ?? null);
    pill.style.background = bg;
    pill.style.borderColor = border;
    return;
  }
  const size = icaoMarkerIconSize(icao);
  marker.setIcon(
    L.divIcon({
      className: 'live-map-icao-marker',
      html: icaoMarkerHtml(icao, on, 0, grade),
      iconSize: size,
      iconAnchor: [size[0] / 2, size[1] / 2],
    }),
  );
}
