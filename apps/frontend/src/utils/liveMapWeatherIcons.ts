/**
 * Inline SVG markers for TAC weather overlays. [Corpus: ui-style]
 */

/**
 * Temperature badge HTML.
 *
 * @param celsius - Degrees C from TAC
 * @param unit - Operator display unit (C or F)
 * @returns HTML snippet for a DivIcon
 * @example
 * const _ = true;
 */
export function temperatureIconHtml(celsius: number, unit: 'C' | 'F' = 'C'): string {
  const value = unit === 'C' ? celsius : Math.round((celsius * 9) / 5 + 32);
  const label = `${value}${unit === 'C' ? '°C' : '°F'}`;
  return `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:18px;padding:0 4px;border-radius:4px;background:#fff7ed;border:1px solid #c2410c;color:#9a3412;font:600 10px/16px ui-sans-serif,system-ui,sans-serif">${label}</span>`;
}
