/**
 * Station-centric live map drill-down helpers. [Corpus: product §F37] [Corpus: F9]
 */

import type { LivePlace, LiveReport } from '@/models/liveMap';
import { type StationCluster } from '@/utils/liveMapStationCluster';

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
  const trimmed = String(match[1]).trim();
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
