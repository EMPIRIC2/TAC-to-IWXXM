/**
 * Fetch, refresh, and focus-fly effects for the live world map (F37).
 *
 * Split from useLiveWorldMap.ts to stay inside the line budget.
 */

import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type L from 'leaflet';
import {
  fetchLivePlaces,
  LIVE_MAP_ERROR,
  LIVE_MAP_REFRESH_MS,
  type LivePlace,
  type MapBounds,
} from '@/utils/liveMap';
import { placesMatch, pointOf } from '@/utils/liveWorldMapHelpers';

/**
 * Setters the fetch effect writes to.
 * @example
 * const _ = true;
 */
export interface LiveWorldMapFetchSinks {
  setPlaces: Dispatch<SetStateAction<LivePlace[]>>;
  setError: (message: string) => void;
  setPhase: (phase: 'loading' | 'ready' | 'refreshing') => void;
  setRefreshTick: Dispatch<SetStateAction<number>>;
}

/**
 * Load places for the view and refresh them every minute.
 *
 * @param bounds - Current map bounds, or null before the first paint
 * @param products - Comma list of products to load; empty turns the fetch off
 * @param refreshTick - Clock that triggers a refetch
 * @param sinks - State setters
 * @example
 * const _ = true;
 */
export function useLiveWorldMapFetch(
  bounds: MapBounds | null,
  products: string,
  refreshTick: number,
  sinks: LiveWorldMapFetchSinks,
): void {
  const { setPlaces, setError, setPhase, setRefreshTick } = sinks;
  useEffect(() => {
    if (!bounds || !products) {
      return undefined;
    }
    const controller = new AbortController();
    fetchLivePlaces(bounds, products, controller.signal)
      .then((next) => {
        setError('');
        setPlaces((current) => (placesMatch(current, next) ? current : next));
        setPhase('ready');
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          return;
        }
        setError(LIVE_MAP_ERROR);
        setPlaces([]);
        setPhase('ready');
      });
    return () => controller.abort();
  }, [bounds, products, refreshTick, setPlaces, setError, setPhase]);

  useEffect(() => {
    if (!bounds || !products) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setPhase('refreshing');
      setRefreshTick((tick) => tick + 1);
    }, LIVE_MAP_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [bounds, products, setPhase, setRefreshTick]);
}

/**
 * Fly to the focused station once; ignore place refreshes so zoom-out sticks.
 *
 * @param mapRef - Leaflet map
 * @param focusStation - Station the Convert page asked for
 * @param places - Loaded places
 * @param focusedFlyRef - Last station flown to
 * @example
 * const _ = true;
 */
export function useFocusStationFly(
  mapRef: MutableRefObject<L.Map | null>,
  focusStation: string,
  places: LivePlace[],
  focusedFlyRef: MutableRefObject<string>,
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!focusStation) {
      focusedFlyRef.current = '';
      return;
    }
    if (!map || focusedFlyRef.current === focusStation) {
      return;
    }
    const place = places.find((item) => item.place_key === focusStation);
    if (!place) {
      return;
    }
    focusedFlyRef.current = focusStation;
    map.flyTo(pointOf(place), 8);
  }, [focusStation, places, mapRef, focusedFlyRef]);
}
