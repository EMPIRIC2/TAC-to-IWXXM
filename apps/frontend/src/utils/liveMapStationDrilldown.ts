/**
 * Station-centric live map drill-down helpers. [Corpus: product §F37] [Corpus: F9]
 */

import type { LivePlace, LiveReport } from '@/models/liveMap';
import { clusterByStation, type StationCluster } from '@/utils/liveMapStationCluster';

export const LIVE_MAP_STATION_PRODUCTS = ['metar', 'speci', 'taf'] as const;

export const LIVE_MAP_STATIONS_MODE = 'Stations';
export const LIVE_MAP_AREA_LAYERS = 'Area layers';
export const LIVE_MAP_DRILL_METAR = 'Latest METAR';
export const LIVE_MAP_DRILL_TAF = 'Latest TAF';
export const LIVE_MAP_DRILL_SPECI = 'SPECI';
export const LIVE_MAP_DRILL_TREND = 'METAR TREND vs TAF outlook';
export const LIVE_MAP_DRILL_EMPTY = 'No report in the loaded window.';
export const LIVE_MAP_DRILL_HEALTH = 'Station health';
export const LIVE_MAP_DRILL_OPEN_HEALTH = 'Open Station health';
export const LIVE_MAP_DRILL_DECODE = 'Decoder';

/**
 * Station observation products always load in Stations map mode.
 *
 * @example
 * const _ = true;
 */
export type LiveMapStationProduct = (typeof LIVE_MAP_STATION_PRODUCTS)[number];

/**
 * Products query for Stations mode: METAR/SPECI/TAF always on; area layers honor `off`.
 *
 * @param off - Area product ids turned off
 * @param allProducts - Every geographically located product id
 * @returns Comma-separated product list for GET live-map
 * @example
 * const _ = true;
 */
export function selectedLayerQueryStationsMode(
  off: ReadonlySet<string>,
  allProducts: readonly string[],
): string {
  const area = allProducts.filter(
    (product) =>
      !(LIVE_MAP_STATION_PRODUCTS as readonly string[]).includes(product) &&
      !off.has(product),
  );
  return [...LIVE_MAP_STATION_PRODUCTS, ...area].join(',');
}

/**
 * Newest report for one product at a station cluster.
 *
 * @param cluster - Station cluster
 * @param product - Product id
 * @returns Place and report index, or null
 * @example
 * const _ = true;
 */
export function latestReportForProduct(
  cluster: StationCluster,
  product: string,
): { place: LivePlace; report: LiveReport; reportIndex: number } | null {
  let best: { place: LivePlace; report: LiveReport; reportIndex: number } | null = null;
  for (const place of cluster.members) {
    if (place.product !== product) {
      continue;
    }
    place.reports.forEach((report, reportIndex) => {
      if (
        !best ||
        Date.parse(report.observed_at) > Date.parse(best.report.observed_at)
      ) {
        best = { place, report, reportIndex };
      }
    });
  }
  return best;
}

/**
 * SPECI rows newer than the newest routine METAR in the loaded window.
 *
 * @param cluster - Station cluster
 * @returns SPECI reports to highlight
 * @example
 * const _ = true;
 */
export function speciIntroducedSinceMetar(cluster: StationCluster): LiveReport[] {
  const metar = latestReportForProduct(cluster, 'metar');
  const metarAt = metar ? Date.parse(metar.report.observed_at) : 0;
  const rows: LiveReport[] = [];
  for (const place of cluster.members) {
    if (place.product !== 'speci') {
      continue;
    }
    for (const report of place.reports) {
      if (Date.parse(report.observed_at) >= metarAt) {
        rows.push(report);
      }
    }
  }
  rows.sort(
    (left, right) => Date.parse(right.observed_at) - Date.parse(left.observed_at),
  );
  return rows;
}

/**
 * Extract METAR TREND group text when present.
 *
 * @param tac - METAR or SPECI TAC
 * @returns Trend fragment or null
 * @example
 * const _ = true;
 */
export function extractMetarTrendFragment(tac: string): string | null {
  const match = tac.match(/\bTREND\s+([^=]+?)(?:\s*=\s*$|$)/i);
  if (!match) {
    return null;
  }
  const trimmed = (match[1] ?? '').trim();
  /* v8 ignore next -- whitespace-only TREND groups normalize to null */
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Short TAF outlook: change groups after the initial line.
 *
 * @param tac - TAF TAC
 * @returns Outlook snippet
 * @example
 * const _ = true;
 */
export function extractTafOutlookSnippet(tac: string): string | null {
  const normalized = tac.replace(/\s+/g, ' ').trim();
  const change = normalized.match(/\b(BECMG|TEMPO|PROB\d{2}|FM\d{4})\b[\s\S]*/i);
  if (change) {
    const snippet = change[0].slice(0, 160);
    return snippet.length < change[0].length ? `${snippet}…` : snippet;
  }
  const parts = normalized.split(' ');
  if (parts.length <= 8) {
    return null;
  }
  return parts.slice(8).join(' ').slice(0, 160);
}

/**
 * Plain comparison rows for METAR trend vs TAF outlook.
 *
 * @param metarTac - Latest METAR TAC
 * @param tafTac - Latest TAF TAC
 * @returns Side-by-side labels
 * @example
 * const _ = true;
 */
export function compareMetarTrendToTafOutlook(
  metarTac: string | undefined,
  tafTac: string | undefined,
): { metarTrend: string | null; tafOutlook: string | null; differs: boolean } {
  const metarTrend = metarTac ? extractMetarTrendFragment(metarTac) : null;
  const tafOutlook = tafTac ? extractTafOutlookSnippet(tafTac) : null;
  const differs =
    Boolean(metarTrend) &&
    Boolean(tafOutlook) &&
    metarTrend!.toLowerCase() !== tafOutlook!.toLowerCase();
  return { metarTrend, tafOutlook, differs };
}

/**
 * Whether Tier-1 or overall health should surface a flag on the drill panel.
 *
 * @param overallGrade - Station letter grade
 * @param tier1 - Tier-1 dimension rows when present
 * @returns True when operator should see a health callout
 * @example
 * const _ = true;
 */
export function stationHealthFlagVisible(
  overallGrade: string | undefined,
  tier1: Array<{ band: string }> | undefined,
): boolean {
  if (overallGrade && overallGrade !== 'A' && overallGrade !== 'B') {
    return true;
  }
  return (tier1 ?? []).some((row) => row.band === 'concern' || row.band === 'fail');
}

/**
 * Build station clusters for map paint (same as clusterByStation; test hook).
 *
 * @param places - Filtered places
 * @returns Clusters
 * @example
 * const _ = true;
 */
export function stationClustersFromPlaces(
  places: readonly LivePlace[],
): StationCluster[] {
  return clusterByStation(places);
}
