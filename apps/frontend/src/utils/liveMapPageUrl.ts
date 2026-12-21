/**
 * Address and cross-page links of the Live map page: keep `?station=` in
 * step with the selected station, and build the Live feed link for the
 * metric the map is coloured by.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import type { LmpMetric } from '@/utils/liveMapPageMetrics';

/**
 * Put the selected station in the address bar without a new history entry.
 *
 * @param code - Station code
 * @example
 * const _ = true;
 */
export function replaceStationParam(code: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('station', code);
  window.history.replaceState(
    window.history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  );
}

/**
 * Query of the Live feed link: TAF reports when the map shows TAF
 * timeliness, METAR reports for every other metric.
 *
 * @param code - Station code
 * @param metric - Metric the map is coloured by
 * @returns Query string
 * @example
 * const _ = true;
 */
export function feedSearch(code: string, metric: LmpMetric): string {
  const product = metric === 'tt' ? 'TAF' : 'METAR';
  return `?station=${encodeURIComponent(code)}&product=${product}`;
}
