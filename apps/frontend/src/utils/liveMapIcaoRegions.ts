/**
 * ICAO location-indicator clustering for Stations map mode. [Corpus: product §F37]
 *
 * At world and continent zoom the Live map paints one chip per cluster
 * instead of hundreds of overlapping ICAO chips. Stations group by their
 * ICAO location indicator, not by a geographic bounding box:
 *
 * - Level `region` (zoom < 4): first letter → ICAO / WMO regional office.
 *   | Letter | Region |
 *   |--------|--------|
 *   | C, K | North America (NAM) |
 *   | M, T | Caribbean / Central America (CAR) |
 *   | S | South America (SAM) |
 *   | B, E, L, U | Europe (EUR/NAT) |
 *   | D, F, G, H | Africa (AFI) |
 *   | O | Middle East (MID) |
 *   | A, N, P, R, V, W, Y, Z | Asia-Pacific (APAC) |
 *   Prefix overrides: PA, PF, PO, PP (Alaska) → NAM. Anything else → Other.
 * - Level `subregion` (4 ≤ zoom < 6): two-letter prefix → country or
 *   territory (CY Canada, MM Mexico, TJ Puerto Rico, SB Brazil, EG United
 *   Kingdom, LF France, …). The K prefix (contiguous USA) carries no
 *   second-letter meaning, so K stations split by coordinate into USA West
 *   (lon < −104), USA Central (−104 ≤ lon < −90), USA Northeast (lon ≥ −90,
 *   lat ≥ 37) and USA Southeast (lon ≥ −90, lat < 37).
 * - Level `station` (zoom ≥ 6): individual ICAO chips, unchanged.
 *
 * Cluster anchor = centroid of member stations; bounds = member extent.
 * Lookup tables live in `liveMapIcaoPrefixTable.ts`.
 */

import type { StationCluster } from '@/utils/liveMapStationCluster';
import {
  OTHER,
  REGION_BY_LETTER,
  REGION_BY_PREFIX,
  SUBREGION_BY_LETTER,
  SUBREGION_BY_PREFIX,
} from '@/utils/liveMapIcaoPrefixTable';

/**
 * Which chips Stations mode paints at the current zoom.
 * @example
 * const _ = true;
 */
export type IcaoClusterLevel = 'region' | 'subregion' | 'station';

/**
 * One region or sub-region chip and the stations behind it.
 * @example
 * const _ = true;
 */
export type IcaoRegionCluster = {
  /** Stable key (region name or sub-region name). */
  key: string;
  /** Operator-facing name. */
  name: string;
  /** Number of distinct stations. */
  count: number;
  /** Centroid of the member stations: [latitude, longitude]. */
  anchor: [number, number];
  /** Member extent: [[south, west], [north, east]]. */
  bounds: [[number, number], [number, number]];
  /** Member stations. */
  members: StationCluster[];
};

/** First zoom at which sub-region chips replace region chips. */
export const ICAO_SUBREGION_ZOOM = 4;
/** First zoom at which individual ICAO chips replace sub-region chips. */
export const ICAO_STATION_ZOOM = 6;

/**
 * Cluster level for a Leaflet zoom.
 *
 * @param zoom - Current map zoom
 * @returns Region below 4, sub-region below 6, stations from 6
 * @example
 * icaoClusterLevel(2); // 'region'
 */
export function icaoClusterLevel(zoom: number): IcaoClusterLevel {
  if (zoom < ICAO_SUBREGION_ZOOM) {
    return 'region';
  }
  if (zoom < ICAO_STATION_ZOOM) {
    return 'subregion';
  }
  return 'station';
}

/**
 * Lowest zoom of the level one step closer to stations.
 *
 * @param level - Level the chip was drawn at
 * @returns Zoom that reveals the next level
 * @example
 * nextLevelZoom('region'); // 4
 */
export function nextLevelZoom(level: IcaoClusterLevel): number {
  return level === 'region' ? ICAO_SUBREGION_ZOOM : ICAO_STATION_ZOOM;
}

/**
 * ICAO / WMO region for a location indicator.
 *
 * @param icao - Station id
 * @returns Region name
 * @example
 * icaoRegionName('KJFK'); // 'North America (NAM)'
 */
export function icaoRegionName(icao: string): string {
  const code = icao.toUpperCase();
  const prefix = code.slice(0, 2);
  const letter = code.charAt(0);
  return REGION_BY_PREFIX[prefix] ?? REGION_BY_LETTER[letter] ?? OTHER;
}

/**
 * Geographic sub-region for a contiguous-USA (K) station.
 *
 * @param latitude - Latitude in degrees
 * @param longitude - Longitude in degrees
 * @returns One of four USA sub-regions
 * @example
 * usaSubregionName(40.6, -73.7); // 'USA Northeast'
 */
export function usaSubregionName(latitude: number, longitude: number): string {
  if (longitude < -104) {
    return 'USA West';
  }
  if (longitude < -90) {
    return 'USA Central';
  }
  return latitude >= 37 ? 'USA Northeast' : 'USA Southeast';
}

/**
 * Country or territory for a location indicator.
 *
 * @param icao - Station id
 * @param latitude - Latitude in degrees (used for the K split)
 * @param longitude - Longitude in degrees (used for the K split)
 * @returns Sub-region name
 * @example
 * icaoSubregionName('CYYZ', 43.7, -79.6); // 'Canada'
 */
export function icaoSubregionName(
  icao: string,
  latitude: number,
  longitude: number,
): string {
  const code = icao.toUpperCase();
  const prefix = code.slice(0, 2);
  const letter = code.charAt(0);
  if (letter === 'K') {
    return usaSubregionName(latitude, longitude);
  }
  return SUBREGION_BY_PREFIX[prefix] ?? SUBREGION_BY_LETTER[letter] ?? `ICAO ${prefix}`;
}

/**
 * Name used to group one station at a level.
 *
 * @param station - Same-station cluster
 * @param level - Region or sub-region
 * @returns Group name
 * @example
 * const _ = true;
 */
function groupName(station: StationCluster, level: 'region' | 'subregion'): string {
  return level === 'region'
    ? icaoRegionName(station.stationKey)
    : icaoSubregionName(station.stationKey, station.latitude, station.longitude);
}

/**
 * Group stations into region or sub-region chips.
 *
 * @param stations - Same-station clusters already on the map
 * @param level - Region or sub-region
 * @returns One chip per name that has stations, largest first
 * @example
 * icaoRegionClusters(clusterByStation(places), 'region');
 */
export function icaoRegionClusters(
  stations: readonly StationCluster[],
  level: 'region' | 'subregion',
): IcaoRegionCluster[] {
  const groups = new Map<string, StationCluster[]>();
  for (const station of stations) {
    const name = groupName(station, level);
    const members = groups.get(name) ?? [];
    members.push(station);
    groups.set(name, members);
  }
  return [...groups.entries()]
    .map(([name, members]) => {
      let south = Infinity;
      let west = Infinity;
      let north = -Infinity;
      let east = -Infinity;
      let latSum = 0;
      let lngSum = 0;
      for (const member of members) {
        south = Math.min(south, member.latitude);
        north = Math.max(north, member.latitude);
        west = Math.min(west, member.longitude);
        east = Math.max(east, member.longitude);
        latSum += member.latitude;
        lngSum += member.longitude;
      }
      return {
        key: name,
        name,
        count: members.length,
        anchor: [latSum / members.length, lngSum / members.length] as [number, number],
        bounds: [
          [south, west],
          [north, east],
        ] as [[number, number], [number, number]],
        members,
      };
    })
    .sort(
      (left, right) => right.count - left.count || left.name.localeCompare(right.name),
    );
}

/**
 * Accessible name for a region chip.
 *
 * @param cluster - Region chip
 * @returns "<name>, <count> stations"
 * @example
 * regionChipAriaLabel(cluster); // 'Canada, 12 stations'
 */
export function regionChipAriaLabel(
  cluster: Pick<IcaoRegionCluster, 'name' | 'count'>,
) {
  return `${cluster.name}, ${cluster.count} ${cluster.count === 1 ? 'station' : 'stations'}`;
}
