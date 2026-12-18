/**
 * Crowded markers on the Live map: stations whose markers sit closer than
 * {@link LMP_CROWD_PX} screen pixels to another marker at the current zoom.
 * Those markers show the code only, so the value labels do not overlap.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

/** Closest two markers may be, in screen px, before they lose the value label. */
export const LMP_CROWD_PX = 40;

/**
 * Screen position of one marker.
 * @example
 * const _ = true;
 */
export interface LmpPoint {
  /** Station code. */
  code: string;
  /** Container x in px. */
  x: number;
  /** Container y in px. */
  y: number;
}

/**
 * Codes of markers that have another marker within `minPx`.
 *
 * @param points - Marker positions
 * @param minPx - Distance limit in px
 * @returns Codes of crowded markers
 * @example
 * const _ = true;
 */
export function crowdedCodes(
  points: readonly LmpPoint[],
  minPx = LMP_CROWD_PX,
): Set<string> {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const crowded = new Set<string>();
  sorted.forEach((point, index) => {
    for (let next = index + 1; next < sorted.length; next += 1) {
      const other = sorted[next] as LmpPoint;
      if (other.x - point.x >= minPx) {
        break;
      }
      if (Math.hypot(other.x - point.x, other.y - point.y) < minPx) {
        crowded.add(point.code);
        crowded.add(other.code);
      }
    }
  });
  return crowded;
}
