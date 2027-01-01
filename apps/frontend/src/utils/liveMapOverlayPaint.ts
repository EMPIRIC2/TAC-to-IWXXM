/**
 * Build Leaflet overlay markers from TAC parse + visibility. [Corpus: product] F37
 */

import L from 'leaflet';
import { shiftLatLng, WORLD_COPY_LNG_OFFSETS } from '@/utils/liveMap';
import { type LiveMapTempUnit } from '@/utils/liveMapModes';
import { newestTac, parseTacOverlayFields } from '@/utils/liveMapTacParse';
import type { StationCluster } from '@/utils/liveMapStationCluster';
import { temperatureIconHtml } from '@/utils/liveMapWeatherIcons';

/**
 * DivIcon from HTML with a stable overlay class.
 *
 * @param html - Icon HTML
 * @param className - Extra class
 * @param size - Icon box
 * @returns Leaflet icon
 * @example
 * const _ = true;
 */
function divIcon(html: string, className: string, size: [number, number]): L.DivIcon {
  return L.divIcon({
    className: `live-map-tac-overlay ${className}`,
    html,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] / 2],
  });
}

/**
 * Non-interactive marker at a lat/lng.
 *
 * @param map - Leaflet map
 * @param at - Lat/lng
 * @param icon - DivIcon
 * @returns Layer
 * @example
 * const _ = true;
 */
function addIconMarker(map: L.Map, at: L.LatLngExpression, icon: L.DivIcon): L.Layer {
  return L.marker(at, {
    interactive: false,
    keyboard: false,
    icon,
  }).addTo(map);
}

/**
 * Paint temperature badges for a station cluster (Temperatures mode).
 *
 * @param map - Leaflet map
 * @param cluster - Same-station cluster
 * @param unit - °C or °F
 * @returns Layers to remove on cleanup
 * @example
 * const _ = true;
 */
export function paintTemperatureMarkers(
  map: L.Map,
  cluster: StationCluster,
  unit: LiveMapTempUnit = 'C',
): L.Layer[] {
  const layers: L.Layer[] = [];
  let temperatureC: number | null = null;
  for (const place of cluster.members) {
    const parsed = parseTacOverlayFields(newestTac(place.reports));
    if (parsed.temperatureC !== null) {
      temperatureC = parsed.temperatureC;
      break;
    }
  }
  if (temperatureC === null) {
    return layers;
  }
  WORLD_COPY_LNG_OFFSETS.forEach((lngOffset) => {
    const at = shiftLatLng(cluster.latitude, cluster.longitude, lngOffset);
    layers.push(
      addIconMarker(
        map,
        at,
        divIcon(
          temperatureIconHtml(temperatureC, unit),
          'tac-overlay-icon-temp',
          [40, 18],
        ),
      ),
    );
  });
  return layers;
}
