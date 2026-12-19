/**
 * Leaflet painting for the Live map page: station markers (design `.mk`
 * buttons), area layers through the existing `drawPlace`, and the existing
 * temperature markers. [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import L from 'leaflet';

import type { LivePlace } from '@/models/liveMap';
import { paintTemperatureMarkers } from '@/utils/liveMapOverlayPaint';
import type { LmpLayer } from '@/utils/liveMapPageFilters';
import { crowdedCodes } from '@/utils/liveMapPageCrowd';
import { markerHtml, markerLabel } from '@/utils/liveMapPageMarkers';
import type { LmpMetric, LmpStation } from '@/utils/liveMapPageMetrics';
import { clusterByStation } from '@/utils/liveMapStationCluster';
import { drawPlace } from '@/utils/liveWorldMapHelpers';

/**
 * Link of the map data licence.
 * @example
 * const _ = true;
 */
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** Attribute that holds the station code on each marker element. */
export const LMP_MARKER_CODE_ATTR = 'data-station-code';

/**
 * Code of the marker that has keyboard focus, or an empty string.
 *
 * @returns Station code
 * @example
 * const _ = true;
 */
export function focusedMarkerCode(): string {
  return (document.activeElement as Element).getAttribute(LMP_MARKER_CODE_ATTR) ?? '';
}

/**
 * Give keyboard focus to the marker of a station, when it is drawn.
 *
 * @param code - Station code
 * @example
 * const _ = true;
 */
export function focusMarker(code: string): void {
  const markers = document.querySelectorAll<HTMLElement>(`[${LMP_MARKER_CODE_ATTR}]`);
  Array.from(markers)
    .find((element) => element.getAttribute(LMP_MARKER_CODE_ATTR) === code)
    ?.focus();
}

/**
 * How one marker is drawn.
 * @example
 * const _ = true;
 */
export interface LmpMarkerLook {
  /** Metric id. */
  metric: LmpMetric;
  /** Whether it is selected. */
  selected: boolean;
  /** Leave out the value label. */
  compact: boolean;
}

/**
 * Draw one station marker: a keyboard button (Enter or Space selects).
 *
 * @param map - Map
 * @param station - Station
 * @param look - Metric, selected and compact
 * @param onPick - Click handler
 * @returns Marker layer
 * @example
 * const _ = true;
 */
export function drawStationMarker(
  map: L.Map,
  station: LmpStation,
  look: LmpMarkerLook,
  onPick: (code: string) => void,
): L.Layer {
  const marker = L.marker([station.lat, station.lng], {
    keyboard: true,
    riseOnHover: true,
    icon: L.divIcon({
      className: 'lmp-mk-icon',
      html: markerHtml(station, look.metric, look.selected, look.compact),
      iconSize: undefined,
    }),
  }).addTo(map);
  marker.on('click', () => onPick(station.code));
  const element = marker.getElement() as HTMLElement;
  element.setAttribute('role', 'button');
  element.setAttribute('tabindex', '0');
  element.setAttribute('aria-label', markerLabel(station, look.metric));
  element.setAttribute('aria-pressed', String(look.selected));
  element.setAttribute('data-testid', `map-marker-${station.code}`);
  element.setAttribute(LMP_MARKER_CODE_ATTR, station.code);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPick(station.code);
    }
  });
  return marker;
}

/**
 * What {@link paintPageLayers} draws.
 * @example
 * const _ = true;
 */
export interface LmpPaint {
  /** Stations to mark. */
  stations: readonly LmpStation[];
  /** Station places, for the temperature layer. */
  stationPlaces: readonly LivePlace[];
  /** Area places. */
  areas: readonly LivePlace[];
  /** Layers that are on. */
  layers: ReadonlySet<LmpLayer>;
  /** Metric id. */
  metric: LmpMetric;
  /** Selected station code. */
  selected: string;
  /** Marker click. */
  onPick: (code: string) => void;
}

/**
 * Draw markers (value labels hidden where markers crowd), area layers
 * and temperatures.
 *
 * @param map - Map
 * @param paint - What to draw
 * @returns Drawn layers, for removal
 * @example
 * const _ = true;
 */
export function paintPageLayers(map: L.Map, paint: LmpPaint): L.Layer[] {
  const crowded = crowdedCodes(
    paint.stations.map((station) => {
      const point = map.latLngToContainerPoint([station.lat, station.lng]);
      return { code: station.code, x: point.x, y: point.y };
    }),
  );
  const drawn = paint.stations.map((station) =>
    drawStationMarker(
      map,
      station,
      {
        metric: paint.metric,
        selected: station.code === paint.selected,
        compact: crowded.has(station.code),
      },
      paint.onPick,
    ),
  );
  paint.areas
    .filter((place) => paint.layers.has(place.product as LmpLayer))
    .forEach((place) => drawn.push(drawPlace(map, place)));
  if (paint.layers.has('temps')) {
    clusterByStation(paint.stationPlaces).forEach((cluster) =>
      drawn.push(...paintTemperatureMarkers(map, cluster)),
    );
  }
  return drawn;
}
