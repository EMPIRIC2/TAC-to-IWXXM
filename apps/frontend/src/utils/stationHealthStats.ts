/**
 * Station health stat tiles: graded count, grade mix, ICAO 95 % line, silent stations.
 * [Corpus: product §F39] [Corpus: domain]
 */

import type {
  StationHealthEvalBenchmark,
  StationHealthListItem,
} from './stationHealthApi';
import { STATION_HEALTH_EVAL_LOADING } from './stationHealthCopy';
import { tier1ByMetricId } from './stationHealthTier1Table';

/** Grade letters shown in the mix bar, best first. */
export const STATION_HEALTH_GRADE_LETTERS = ['A', 'B', 'C', 'D', 'F'] as const;

/** ICAO Annex 3 availability line (percent). */
export const STATION_HEALTH_ICAO_LINE_PCT = 95;

/**
 * Computed tile values.
 * @example
 * const _ = true;
 */
export interface StationHealthStats {
  /** Stations in the matrix after filters. */
  graded: number;
  /** Total stations the API reports for the filter set. */
  total: number;
  /** Count per grade letter. */
  gradeMix: Array<{ grade: string; count: number; pct: number }>;
  /** Stations whose METAR availability is under the ICAO 95 % line. */
  belowIcaoLine: number;
  /** Stations with expected METARs and none received. */
  silent: string[];
}

/**
 * Compute the stat tile values from the loaded list.
 *
 * @param stations - Loaded station rows
 * @param gradeCounts - Summary grade counts from the API
 * @param total - Summary station count from the API
 * @returns Tile values
 * @example
 * const _ = true;
 */
export function computeStationHealthStats(
  stations: StationHealthListItem[],
  gradeCounts: Record<string, number>,
  total: number | undefined,
): StationHealthStats {
  const mixTotal = STATION_HEALTH_GRADE_LETTERS.reduce(
    (sum, letter) => sum + (gradeCounts[letter] ?? 0),
    0,
  );
  const gradeMix = STATION_HEALTH_GRADE_LETTERS.map((grade) => {
    const count = gradeCounts[grade] ?? 0;
    return { grade, count, pct: mixTotal > 0 ? (count / mixTotal) * 100 : 0 };
  });
  let belowIcaoLine = 0;
  const silent: string[] = [];
  for (const row of stations) {
    const dim = tier1ByMetricId(row.tier1_dimensions).metar_availability;
    if (!dim) {
      continue;
    }
    if (dim.score_pct != null && dim.score_pct < STATION_HEALTH_ICAO_LINE_PCT) {
      belowIcaoLine += 1;
    }
    if (dim.denominator > 0 && dim.numerator === 0) {
      silent.push(row.icao);
    }
  }
  silent.sort();
  return {
    graded: stations.length,
    total: total ?? stations.length,
    gradeMix,
    belowIcaoLine,
    silent,
  };
}

/**
 * Short list of ICAO ids for the Silent tile ("TTPP, MZBZ, MKJP +4").
 *
 * @param icaos - Sorted ICAO ids
 * @param max - Ids to show before the "+n" tail
 * @returns Display string or "None"
 * @example
 * const _ = true;
 */
export function formatSilentStations(icaos: string[], max = 3): string {
  if (icaos.length === 0) {
    return 'None';
  }
  const head = icaos.slice(0, max).join(', ');
  const rest = icaos.length - max;
  return rest > 0 ? `${head} +${rest}` : head;
}

/**
 * One-line summary of the live evaluation snapshot.
 *
 * @param snapshot - Loaded snapshot or null while loading
 * @returns Display text
 * @example
 * const _ = true;
 */
export function formatEvalOneLiner(
  snapshot: StationHealthEvalBenchmark | null,
): string {
  if (!snapshot) {
    return STATION_HEALTH_EVAL_LOADING;
  }
  const iwxxm = snapshot.iwxxm_validation;
  return `Partial decode ${snapshot.partial_decode_count} · Lint ${snapshot.lint_count} · Convert fail ${snapshot.convert_failure_count} · IWXXM pass ${iwxxm?.pass ?? 0} / fail ${iwxxm?.fail ?? 0}`;
}
