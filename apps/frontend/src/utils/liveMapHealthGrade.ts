/**
 * Station health grades on the live map (health overlay). [Corpus: product §F37/F39]
 *
 * The overlay asks `GET /station-health?window=6h&icao=<csv>` for the
 * stations in view, in chunks of 50 ICAOs, then colours chips and the
 * Grade column by letter grade.
 */

import {
  fetchStationHealthList,
  type StationHealthListItem,
} from '@/utils/stationHealthApi';

/** Most ICAOs one station-health list request may carry. */
export const LIVE_MAP_HEALTH_CHUNK = 50;
/** Window the overlay grades against. */
export const LIVE_MAP_HEALTH_WINDOW = '6h';
/** Grade shown when a station has no graded records. */
export const LIVE_MAP_GRADE_NA = 'n/a';

/**
 * Grade and METAR availability for one station, as the overlay needs them.
 * @example
 * const _ = true;
 */
export type LiveMapHealthEntry = {
  icao: string;
  grade: string;
  metarAvailabilityNumerator: number | null;
  metarAvailabilityDenominator: number | null;
};

const GRADE_RANK: Record<string, number> = { F: 0, C: 1, B: 2, A: 3 };
const GRADE_COLOR: Record<string, { bg: string; border: string }> = {
  A: { bg: '#15803d', border: '#16a34a' },
  B: { bg: '#ca8a04', border: '#eab308' },
  C: { bg: '#ea580c', border: '#f97316' },
  F: { bg: '#dc2626', border: '#ef4444' },
};
const GRADE_NA_COLOR = { bg: '#6b7280', border: '#9ca3af' };

/**
 * Chip colours for a letter grade; grey when unknown.
 *
 * @param grade - `A`, `B`, `C`, `F`, or anything else
 * @returns Background and border colours
 * @example
 * const _ = true;
 */
export function gradeChipColor(grade: string | null | undefined): {
  bg: string;
  border: string;
} {
  return GRADE_COLOR[(grade ?? '').toUpperCase()] ?? GRADE_NA_COLOR;
}

/**
 * Sort rank with the worst grade first; unknown grades sort last.
 *
 * @param grade - Letter grade or null
 * @returns 0 for F up to 4 for unknown
 * @example
 * const _ = true;
 */
export function gradeRank(grade: string | null | undefined): number {
  return GRADE_RANK[(grade ?? '').toUpperCase()] ?? 4;
}

/**
 * Grade label for display; `n/a` when unknown.
 *
 * @param grade - Letter grade or null
 * @returns Display text
 * @example
 * const _ = true;
 */
export function gradeLabel(grade: string | null | undefined): string {
  const upper = (grade ?? '').toUpperCase();
  return upper in GRADE_RANK ? upper : LIVE_MAP_GRADE_NA;
}

/**
 * Split ICAO ids into request-sized chunks, de-duplicated and sorted.
 *
 * @param icaos - Station ids
 * @param size - Chunk size
 * @returns Chunks
 * @example
 * const _ = true;
 */
export function chunkIcaos(
  icaos: readonly string[],
  size = LIVE_MAP_HEALTH_CHUNK,
): string[][] {
  const unique = [...new Set(icaos.map((icao) => icao.toUpperCase()))].sort();
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += size) {
    chunks.push(unique.slice(index, index + size));
  }
  return chunks;
}

/**
 * Overlay entries keyed by ICAO from station health list rows.
 *
 * @param items - Station rows from the list response
 * @returns Map of ICAO to grade and METAR availability
 * @example
 * const _ = true;
 */
export function healthEntriesFromList(
  items: readonly StationHealthListItem[],
): Map<string, LiveMapHealthEntry> {
  const entries = new Map<string, LiveMapHealthEntry>();
  for (const item of items) {
    const availability = (item.tier1_dimensions ?? []).find(
      (dimension) => dimension.id === 'metar_availability',
    );
    entries.set(item.icao.toUpperCase(), {
      icao: item.icao.toUpperCase(),
      grade: gradeLabel(item.overall_grade),
      metarAvailabilityNumerator: availability?.numerator ?? null,
      metarAvailabilityDenominator: availability?.denominator ?? null,
    });
  }
  return entries;
}

/**
 * True when a station is graded F and sent no METAR in the window.
 *
 * @param entry - Overlay entry, or undefined when the station is not graded
 * @returns Whether to show a "Station silent" card
 * @example
 * const _ = true;
 */
export function stationIsSilent(entry: LiveMapHealthEntry | undefined): boolean {
  return entry?.grade === 'F' && entry.metarAvailabilityNumerator === 0;
}

/**
 * Grade used to colour a station chip; null while the overlay is off.
 *
 * @param entries - Overlay entries, or undefined when the overlay is off
 * @param icao - Station id
 * @returns Letter grade, `n/a` for an ungraded station, or null
 * @example
 * const _ = true;
 */
export function overlayGradeFor(
  entries: Map<string, LiveMapHealthEntry> | undefined,
  icao: string,
): string | null {
  if (!entries) {
    return null;
  }
  return entries.get(icao.toUpperCase())?.grade ?? LIVE_MAP_GRADE_NA;
}

/**
 * Fetch overlay grades for the stations in view, 50 ICAOs per request.
 *
 * @param icaos - Station ids in view
 * @param signal - Abort signal
 * @returns Entries keyed by ICAO
 * @example
 * const _ = true;
 */
export async function fetchHealthOverlay(
  icaos: readonly string[],
  signal?: AbortSignal,
): Promise<Map<string, LiveMapHealthEntry>> {
  const responses = await Promise.all(
    chunkIcaos(icaos).map((chunk) =>
      fetchStationHealthList({
        window: LIVE_MAP_HEALTH_WINDOW,
        icao: chunk.join(','),
        limit: 5000,
        signal,
      }),
    ),
  );
  const entries = new Map<string, LiveMapHealthEntry>();
  for (const response of responses) {
    healthEntriesFromList(response.stations).forEach((entry, icao) => {
      entries.set(icao, entry);
    });
  }
  return entries;
}
