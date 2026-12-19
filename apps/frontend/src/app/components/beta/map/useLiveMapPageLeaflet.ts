/**
 * Leaflet map of the Live map page: OpenStreetMap tiles, no Leaflet zoom
 * or attribution controls (the page draws its own, as the design does),
 * and the view bounds published for the live-map fetch.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import { boundsOf, LIVE_MAP_CANVAS_TOLERANCE, type MapBounds } from '@/utils/liveMap';
import { OSM_TILE_URL } from '@/utils/mapTileAttribution';

/**
 * Centre and zoom of a map view.
 * @example
 * const _ = true;
 */
export interface LmpView {
  /** Centre as [latitude, longitude]. */
  center: [number, number];
  /** Leaflet zoom. */
  zoom: number;
}

/**
 * Mount the map on the host and move it when the view changes.
 *
 * @param host - Host element
 * @param view - View to show
 * @param setBounds - Receives the view bounds after each move
 * @returns The map
 * @example
 * const _ = true;
 */
export function useLiveMapPageLeaflet(
  host: RefObject<HTMLDivElement>,
  view: LmpView,
  setBounds: (bounds: MapBounds) => void,
): MutableRefObject<L.Map | null> {
  const mapRef = useRef<L.Map | null>(null);
  const viewRef = useRef(view);

  useEffect(() => {
    const node = host.current as HTMLDivElement;
    const renderer = L.canvas({ tolerance: LIVE_MAP_CANVAS_TOLERANCE });
    const map = L.map(node, {
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: true,
      preferCanvas: true,
      renderer,
    }).setView(viewRef.current.center, viewRef.current.zoom);
    mapRef.current = map;
    L.tileLayer(OSM_TILE_URL, { maxZoom: 16 }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(node);
    const publish = () => setBounds(boundsOf(map));
    map.on('moveend', publish);
    publish();
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [host, setBounds]);

  useEffect(() => {
    mapRef.current?.setView(view.center, view.zoom);
  }, [view]);

  return mapRef;
}
