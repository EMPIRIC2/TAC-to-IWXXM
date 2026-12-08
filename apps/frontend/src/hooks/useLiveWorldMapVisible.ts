/**
 * Visible places and country names for the live map (F37).
 *
 * The visible list keeps its identity across refresh ticks and refetches
 * while the filtered result is unchanged, so the map does not repaint (and
 * close the open station card) for data that did not change.
 */

import { useMemo, useState } from 'react';
import { airports } from '@/utils/airportsData';
import { filterPlaces, type LivePlace, type MapTimePreset } from '@/utils/liveMap';
import { placeRegion } from '@/utils/liveMapRegions';
import { placeIsActiveNow } from '@/utils/liveMapValidity';
import { placesMatch } from '@/utils/liveWorldMapHelpers';

/**
 * Filters the operator can set on the live map.
 * @example
 * const _ = true;
 */
export type VisibleFilters = {
  country: string;
  region: string;
  timePreset: MapTimePreset;
  phenomena: ReadonlySet<string>;
  activeOnly: boolean;
};

/**
 * Sorted country names of the loaded stations.
 *
 * @param loaded - Places loaded for the view
 * @returns Country names for the filter
 * @example
 * const _ = true;
 */
export function useCountryNames(loaded: LivePlace[]): string[] {
  return useMemo(
    () =>
      [
        ...new Set(
          loaded
            .map((place) => airports.findWhere({ icao: place.place_key })?.country)
            .filter((name): name is string => Boolean(name)),
        ),
      ].sort((left, right) => left.localeCompare(right)),
    [loaded],
  );
}

/**
 * Places that pass the filters, with a stable identity when unchanged.
 *
 * @param loaded - Places loaded for the view
 * @param filters - Operator filters
 * @param refreshTick - Clock that re-evaluates "active now"
 * @returns Filtered places; the previous array when nothing changed
 * @example
 * const _ = true;
 */
export function useVisiblePlaces(
  loaded: LivePlace[],
  filters: VisibleFilters,
  refreshTick: number,
): LivePlace[] {
  const { country, region, timePreset, phenomena, activeOnly } = filters;
  const next = useMemo(
    () =>
      filterPlaces(loaded, {
        country,
        region,
        time: timePreset,
        phenomena,
        activeOnly,
        placeIsActiveNow,
        countryOf: (placeKey) => airports.findWhere({ icao: placeKey })?.country,
        regionOf: (latitude, longitude) => placeRegion(latitude, longitude),
      }),
    // refreshTick is a clock: "active now" must be re-evaluated on each tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded, country, region, timePreset, phenomena, activeOnly, refreshTick],
  );
  // Keep the previous array while the filtered result is unchanged.
  const [stable, setStable] = useState(next);
  const same = useMemo(
    () => next === stable || placesMatch(stable, next),
    [next, stable],
  );
  if (!same) {
    setStable(next);
  }
  return same ? stable : next;
}
