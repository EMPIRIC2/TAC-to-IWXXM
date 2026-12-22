/**
 * Keep only the places inside the current map viewport. [Corpus: product §F37]
 *
 * The live-map fetch returns every place in the requested box, which at world
 * zoom is the whole catalog. The stations table and warnings strip must list
 * only what the operator can see, so they filter by the map bounds first.
 */
import type { LivePlace, MapBounds } from '@/models/liveMap';

/** Most rows the stations table draws; the rest need zoom or Find. */
export const LIVE_MAP_TABLE_ROW_CAP = 200;

/**
 * Wrap a longitude into the -180..180 range.
 *
 * @param lng - Longitude in degrees, any range
 * @returns Equivalent longitude in -180..180
 * @example
 * const _ = true;
 */
export function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Whether a point sits inside the bounds, crossing the antimeridian when the
 * west edge is east of the east edge.
 *
 * @param lat - Latitude
 * @param lng - Longitude
 * @param bounds - Map bounds
 * @returns True when the point is in view
 * @example
 * const _ = true;
 */
export function pointInBounds(lat: number, lng: number, bounds: MapBounds): boolean {
  if (lat < bounds.south || lat > bounds.north) {
    return false;
  }
  if (bounds.east - bounds.west >= 360) {
    return true;
  }
  const west = wrapLng(bounds.west);
  const east = wrapLng(bounds.east);
  const point = wrapLng(lng);
  return west <= east ? point >= west && point <= east : point >= west || point <= east;
}

/**
 * Places whose anchor lies inside the bounds; every place when bounds are unknown.
 *
 * @param places - Filtered places
 * @param bounds - Current map bounds, or null before the first move
 * @returns Places in view
 * @example
 * const _ = true;
 */
export function placesInBounds(
  places: readonly LivePlace[],
  bounds: MapBounds | null,
): LivePlace[] {
  if (!bounds) {
    return [...places];
  }
  return places.filter((place) =>
    pointInBounds(place.latitude, place.longitude, bounds),
  );
}

/**
 * Note shown when the table draws fewer rows than match.
 *
 * @param shown - Rows drawn
 * @param matched - Rows that matched the filters
 * @returns Plain-language note, or empty when nothing was cut
 * @example
 * const _ = true;
 */
export function rowCapNote(shown: number, matched: number): string {
  if (matched <= shown) {
    return '';
  }
  return `Showing the first ${shown} of ${matched} stations. Zoom in or use Find to narrow the list.`;
}
