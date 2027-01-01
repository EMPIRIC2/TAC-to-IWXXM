/**
 * Same-station clustering for live map pins. [Corpus: product] F37
 */

import { type LivePlace } from '@/utils/liveMap';

/**
 * One originating station with every loaded point product at that key.
 * @example
 * const _ = true;
 */
export interface StationCluster {
  stationKey: string;
  latitude: number;
  longitude: number;
  members: LivePlace[];
}

/**
 * True when the place draws as a station point (not an area shape).
 *
 * @param place - Cached place
 * @returns Whether it belongs in a station cluster
 * @example
 * const _ = true;
 */
/**
 * isStationPointPlace.
 * @example
 * const _ = true;
 */
export function isStationPointPlace(place: LivePlace): boolean {
  const kind = place.geometry?.kind;
  return !kind || kind === 'point';
}

/**
 * Group point places that share an originating station into one cluster.
 *
 * Area shapes are omitted — callers still draw those separately.
 *
 * @param places - Visible places
 * @returns Clusters keyed by station
 * @example
 * const _ = true;
 */
/**
 * clusterByStation.
 * @example
 * const _ = true;
 */
export function clusterByStation(places: readonly LivePlace[]): StationCluster[] {
  const buckets = new Map<string, LivePlace[]>();
  for (const place of places) {
    if (!isStationPointPlace(place)) {
      continue;
    }
    const group = buckets.get(place.place_key) ?? [];
    group.push(place);
    buckets.set(place.place_key, group);
  }
  return [...buckets.entries()].map(([stationKey, members]) => {
    const anchor = members[0] as LivePlace;
    return {
      stationKey,
      latitude: anchor.latitude,
      longitude: anchor.longitude,
      members,
    };
  });
}
