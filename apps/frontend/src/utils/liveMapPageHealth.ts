/**
 * Station health scores for the stations on the Live map, read from
 * `GET /api/v1/station-health?window=1d&icao=<up to 50 codes>` Tier 1
 * dimensions. [Corpus: api §Station health] [Corpus: tech-spec TR-13 TR-16]
 */

import { betaJson, betaQuery } from '@/utils/betaApi';
import type { LmpHealth } from '@/utils/liveMapPageMetrics';
import type {
  StationHealthListResponse,
  StationTier1Dimension,
} from '@/utils/stationHealthApi';

/** Most codes the API takes in one `icao` filter. */
export const LMP_HEALTH_CHUNK = 50;
/** Most requests for one view, so a world view does not flood the API. */
export const LMP_HEALTH_MAX_CHUNKS = 10;

/**
 * Score of one dimension, or null.
 *
 * @param dims - Tier 1 dimensions
 * @param id - Dimension id
 * @returns Percent or null
 */
function score(dims: readonly StationTier1Dimension[], id: string): number | null {
  const value = dims.find((dim) => dim.id === id)?.score_pct;
  return typeof value === 'number' ? value : null;
}

/**
 * Health scores from Tier 1 dimensions. A grey availability with a zero
 * denominator means the station has no schedule.
 *
 * @param dims - Tier 1 dimensions
 * @returns Scores
 * @example
 * const _ = true;
 */
export function healthFromDims(dims: readonly StationTier1Dimension[]): LmpHealth {
  const avail = dims.find((dim) => dim.id === 'metar_availability');
  return {
    mt: score(dims, 'metar_timeliness'),
    tt: score(dims, 'taf_timeliness'),
    xsd: score(dims, 'iwxxm_xsd_pass'),
    syntax: score(dims, 'tac_syntax_validity'),
    avail: score(dims, 'metar_availability'),
    hasSchedule: Boolean(avail && !(avail.band === 'grey' && avail.denominator === 0)),
  };
}

/**
 * Split codes into API-sized groups, capped at {@link LMP_HEALTH_MAX_CHUNKS}.
 *
 * @param codes - ICAO codes
 * @returns Groups of at most 50
 * @example
 * const _ = true;
 */
export function healthChunks(codes: readonly string[]): string[][] {
  const groups: string[][] = [];
  for (
    let at = 0;
    at < codes.length && groups.length < LMP_HEALTH_MAX_CHUNKS;
    at += LMP_HEALTH_CHUNK
  ) {
    groups.push(codes.slice(at, at + LMP_HEALTH_CHUNK));
  }
  return groups;
}

/**
 * Fetch health scores for stations.
 *
 * @param codes - ICAO codes
 * @param signal - Abort signal
 * @returns Scores by ICAO code
 * @example
 * const _ = true;
 */
export async function fetchPageHealth(
  codes: readonly string[],
  signal: AbortSignal,
): Promise<Map<string, LmpHealth>> {
  const out = new Map<string, LmpHealth>();
  const bodies = await Promise.all(
    healthChunks(codes).map((group) =>
      betaJson<StationHealthListResponse>(
        `/station-health${betaQuery({ window: '1d', icao: group.join(','), limit: group.length })}`,
        { signal },
      ),
    ),
  );
  for (const body of bodies) {
    for (const station of body.stations ?? []) {
      out.set(
        station.icao.toUpperCase(),
        healthFromDims(station.tier1_dimensions ?? []),
      );
    }
  }
  return out;
}
