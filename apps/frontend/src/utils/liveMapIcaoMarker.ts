/**
 * ICAO-labeled station markers for Stations map mode. [Corpus: product §F37]
 */

import { gradeChipColor } from '@/utils/liveMapHealthGrade';

/**
 * Pixel size for an ICAO marker badge.
 *
 * @param icao - Station id
 * @returns [width, height]
 * @example
 * const _ = true;
 */
export function icaoMarkerIconSize(icao: string): [number, number] {
  const width = Math.max(44, 8 + icao.length * 7);
  return [width, 22];
}

/**
 * HTML for a Leaflet divIcon station label.
 *
 * @param icao - Airport code
 * @param highlighted - Pointer hover state
 * @param worldCopy - Longitude offset of the world copy the chip sits on
 * @param grade - Health overlay grade; colours the resting chip when given
 * @returns Inline HTML string
 * @example
 * const _ = true;
 */
export function icaoMarkerHtml(
  icao: string,
  highlighted: boolean,
  worldCopy = 0,
  grade: string | null = null,
): string {
  const { bg, border } = icaoChipPalette(highlighted, grade);
  const gradeAttr = grade === null ? '' : ` data-grade="${grade}"`;
  return `<span data-testid="live-map-icao-chip" data-world-copy="${worldCopy}"${gradeAttr} style="display:inline-flex;align-items:center;justify-content:center;min-width:2.5rem;height:22px;padding:0 6px;border-radius:6px;border:1px solid ${border};background:${bg};color:#fff;font:700 11px/22px ui-sans-serif,system-ui,sans-serif;letter-spacing:0.02em">${icao}</span>`;
}

/**
 * Resting or hover colours for an ICAO chip, grade-coloured when the overlay is on.
 *
 * @param highlighted - Pointer hover state
 * @param grade - Overlay grade, or null when the overlay is off
 * @returns Pill background and border colours
 * @example
 * const _ = true;
 */
export function icaoChipPalette(
  highlighted: boolean,
  grade: string | null,
): { bg: string; border: string } {
  if (highlighted || grade === null) {
    return regionChipPalette(highlighted);
  }
  return gradeChipColor(grade);
}

/**
 * Pixel size for a region / sub-region cluster chip.
 *
 * @param name - Region name
 * @param count - Station count
 * @returns [width, height]
 * @example
 * const _ = true;
 */
export function regionChipIconSize(name: string, count: number): [number, number] {
  const text = `${name} · ${count}`;
  const width = Math.min(260, Math.max(64, 14 + text.length * 6.5));
  return [Math.round(width), 24];
}

/**
 * Region chip colours for the resting and hover states.
 *
 * @param highlighted - Pointer hover state
 * @returns Pill background, border and count badge colours
 * @example
 * const _ = true;
 */
export function regionChipPalette(highlighted: boolean): {
  bg: string;
  border: string;
  badge: string;
} {
  return highlighted
    ? { bg: '#0f766e', border: '#14b8a6', badge: '#115e59' }
    : { bg: '#111827', border: '#374151', badge: '#374151' };
}

/**
 * HTML for a Leaflet divIcon region / sub-region cluster chip.
 *
 * Same dark pill as the ICAO chip, with the station count as a badge.
 *
 * @param name - Region name
 * @param count - Station count
 * @param highlighted - Pointer hover state
 * @param worldCopy - Longitude offset of the world copy the chip sits on
 * @returns Inline HTML string
 * @example
 * const _ = true;
 */
export function regionChipHtml(
  name: string,
  count: number,
  highlighted: boolean,
  worldCopy = 0,
): string {
  const { bg, border, badge } = regionChipPalette(highlighted);
  return (
    `<span data-testid="live-map-region-chip" data-world-copy="${worldCopy}" style="display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 6px 0 9px;border-radius:999px;border:1px solid ${border};background:${bg};color:#fff;font:600 11px/24px ui-sans-serif,system-ui,sans-serif;white-space:nowrap;cursor:pointer">` +
    `<span>${name}</span>` +
    `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:${badge};font:700 10px/18px ui-sans-serif,system-ui,sans-serif">${count}</span>` +
    `</span>`
  );
}
