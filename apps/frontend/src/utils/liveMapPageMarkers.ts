/**
 * Markup of the Live map station markers (design `.mk`): status shape,
 * ICAO code and the metric value, plus the accessible name.
 * [Corpus: ui-style §Live map] [Corpus: tech-spec TR-U04]
 */

import { LMP_NO_DATA } from '@/utils/liveMapPageCopy';
import {
  metricLabel,
  metricStatus,
  metricText,
  type LmpMetric,
  type LmpStation,
} from '@/utils/liveMapPageMetrics';

/**
 * Escape text for HTML.
 *
 * @param text - Raw text
 * @returns Escaped text
 * @example
 * const _ = true;
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Inner HTML of one marker.
 *
 * @param station - Station
 * @param metric - Metric id
 * @param selected - Whether it is the selected station
 * @param compact - Leave out the value label (another marker is close by)
 * @returns HTML
 * @example
 * const _ = true;
 */
export function markerHtml(
  station: LmpStation,
  metric: LmpMetric,
  selected: boolean,
  compact = false,
): string {
  const status = metricStatus(station, metric);
  const value = compact
    ? ''
    : `<span class="lmp-mk__val">${escapeHtml(metricText(station, metric))}</span>`;
  return (
    `<span class="lmp-mk${selected ? ' lmp-mk--on' : ''}">` +
    `<span class="lmp-shape lmp-shape--${status}" aria-hidden="true"></span>` +
    `${escapeHtml(station.code)}${value}</span>`
  );
}

/**
 * Accessible name of one marker: `TTPP Port of Spain, TAF timeliness 0%`.
 *
 * @param station - Station
 * @param metric - Metric id
 * @returns Name
 * @example
 * const _ = true;
 */
export function markerLabel(station: LmpStation, metric: LmpMetric): string {
  const value = metricText(station, metric) || LMP_NO_DATA;
  const name = station.name ? ` ${station.name}` : '';
  return `${station.code}${name}, ${metricLabel(metric)} ${value}`;
}
