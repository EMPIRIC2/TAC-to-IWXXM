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

import {
  OTHER,
  REGION_BY_LETTER,
  REGION_BY_PREFIX,
} from '@/utils/liveMapIcaoPrefixTable';

/**
 * ICAO / WMO region for a location indicator.
 *
 * @param icao - Station id
 * @returns Region name
 * @example
 * const _ = true;
 */
export function icaoRegionName(icao: string): string {
  const code = icao.toUpperCase();
  const prefix = code.slice(0, 2);
  const letter = code.charAt(0);
  return REGION_BY_PREFIX[prefix] ?? REGION_BY_LETTER[letter] ?? OTHER;
}
