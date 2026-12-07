/** Leaflet map host setup for Live world map. */
import { useEffect, type MutableRefObject, type RefObject } from 'react';
import L from 'leaflet';
import { boundsOf, LIVE_MAP_CANVAS_TOLERANCE, type MapBounds } from '@/utils/liveMap';
import { OSM_TILE_ATTRIBUTION, OSM_TILE_URL } from '@/utils/mapTileAttribution';

/**
 * Mount Leaflet on the map host element and publish bounds/zoom to React state.
 *
 * @example
 * const _ = true;
 */
export function useLiveWorldMapLeafletHost(
  host: RefObject<HTMLDivElement | null>,
  mapRef: MutableRefObject<L.Map | null>,
  setBounds: (bounds: MapBounds) => void,
  setZoom: (zoom: number) => void,
): void {
  useEffect(() => {
    const node = host.current as HTMLDivElement;
    const vectors = L.canvas({ tolerance: LIVE_MAP_CANVAS_TOLERANCE });
    const map = L.map(node, {
      scrollWheelZoom: true,
      preferCanvas: true,
      renderer: vectors,
    }).setView([20, 0], 2);
    map.options.renderer = vectors;
    mapRef.current = map;
    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_TILE_ATTRIBUTION,
      maxZoom: 16,
    }).addTo(map);
    const fit = () => {
      map.invalidateSize();
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    const publish = () => {
      setBounds(boundsOf(map));
      setZoom(map.getZoom());
    };
    map.on('moveend', publish);
    map.on('zoomend', publish);
    publish();
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [host, mapRef, setBounds, setZoom]);
}
