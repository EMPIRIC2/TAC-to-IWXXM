/**
 * ICAO-labeled station markers for Stations map mode. [Corpus: product §F37]
 */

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
 * @returns Inline HTML string
 * @example
 * const _ = true;
 */
export function icaoMarkerHtml(icao: string, highlighted: boolean): string {
  const bg = highlighted ? '#0f766e' : '#111827';
  const border = highlighted ? '#14b8a6' : '#374151';
  return `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:2.5rem;height:22px;padding:0 6px;border-radius:6px;border:1px solid ${border};background:${bg};color:#fff;font:700 11px/22px ui-sans-serif,system-ui,sans-serif;letter-spacing:0.02em">${icao}</span>`;
}
