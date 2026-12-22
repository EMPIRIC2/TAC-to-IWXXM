/**
 * Rows for the "Stations in view" table under the live map.
 * [Corpus: product §F37] [Corpus: ui-style]
 */

import { airports } from '@/utils/airportsData';
import { agreementText } from '@/utils/liveMapForecastAgree';
import {
  extractMetarChangeGroup,
  nextTafText,
  observationAgeText,
  tafInForce,
  trendText,
  type TafInForce,
} from '@/utils/liveMapForecastDecode';
import type { LiveMapHealthEntry } from '@/utils/liveMapHealthGrade';
import { decodeMetarFields, type DecodedMetar } from '@/utils/liveMapMetarDecode';
import { clusterByStation, type StationCluster } from '@/utils/liveMapStationCluster';
import {
  compareMetarTrendToTafOutlook,
  latestReportForProduct,
} from '@/utils/liveMapStationDrilldown';
import type { LivePlace, LiveReport } from '@/models/liveMap';

/** Flag chip labels. */
export const LIVE_MAP_FLAG_SPECI = 'SPECI';
/** Flag chip labels. */
export const LIVE_MAP_FLAG_CHANGE = 'TEMPO/BECMG';
/** Flag chip labels. */
export const LIVE_MAP_FLAG_TAF_AMD = 'TAF AMD';
/** Flag chip labels. */
export const LIVE_MAP_FLAG_NIL = 'NIL';

/**
 * One table row: the newest observation and forecast at a station.
 * @example
 * const _ = true;
 */
export type StationRow = {
  icao: string;
  name: string;
  observation: LiveReport | null;
  observationProduct: 'metar' | 'speci' | null;
  observedMs: number | null;
  decoded: DecodedMetar | null;
  age: { text: string; stale: boolean; minutes: number | null };
  flags: string[];
  trend: string;
  taf: TafInForce;
  tafReport: LiveReport | null;
  agree: string;
  nextTaf: string;
  grade: string | null;
  speciInLastHour: boolean;
};

/**
 * Newest METAR or SPECI at a station.
 *
 * @param cluster - Same-station cluster
 * @returns Report and its product, or nulls
 * @example
 * const _ = true;
 */
export function newestObservation(cluster: StationCluster): {
  report: LiveReport | null;
  product: 'metar' | 'speci' | null;
} {
  const metar = latestReportForProduct(cluster, 'metar');
  const speci = latestReportForProduct(cluster, 'speci');
  if (!metar && !speci) {
    return { report: null, product: null };
  }
  if (metar && speci) {
    const speciNewer =
      Date.parse(speci.report.observed_at) > Date.parse(metar.report.observed_at);
    return speciNewer
      ? { report: speci.report, product: 'speci' }
      : { report: metar.report, product: 'metar' };
  }
  return metar
    ? { report: metar.report, product: 'metar' }
    : { report: (speci as { report: LiveReport }).report, product: 'speci' };
}

/**
 * Station display name: airport name, then country, then empty.
 *
 * @param icao - Station id
 * @returns Name for the table
 * @example
 * const _ = true;
 */
export function stationDisplayName(icao: string): string {
  const airport = airports.findWhere({ icao });
  return airport?.name || airport?.country || '';
}

/**
 * Flag chips for one row.
 *
 * @param product - Newest observation product
 * @param observationTac - Newest observation text
 * @param tafTac - TAF text
 * @returns Flags in display order
 * @example
 * const _ = true;
 */
export function rowFlags(
  product: 'metar' | 'speci' | null,
  observationTac: string | undefined,
  tafTac: string | undefined,
): string[] {
  const flags: string[] = [];
  if (product === 'speci') {
    flags.push(LIVE_MAP_FLAG_SPECI);
  }
  if (hasChangeGroup(observationTac)) {
    flags.push(LIVE_MAP_FLAG_CHANGE);
  }
  if (/\bAMD\b/i.test(tafTac ?? '')) {
    flags.push(LIVE_MAP_FLAG_TAF_AMD);
  }
  if (/\bNIL\b/i.test(`${observationTac ?? ''} ${tafTac ?? ''}`)) {
    flags.push(LIVE_MAP_FLAG_NIL);
  }
  return flags;
}

/**
 * True when a METAR carries a BECMG or TEMPO trend (not NOSIG).
 *
 * @param tac - Observation text
 * @returns Whether the change flag shows
 */
function hasChangeGroup(tac: string | undefined): boolean {
  const change = tac ? extractMetarChangeGroup(tac) : null;
  return change !== null && change !== 'NOSIG';
}

/**
 * Text and stamp of a report, empty when the report is missing.
 *
 * @param report - Report or null
 * @returns Fields without optional chaining at the call site
 */
function reportText(report: LiveReport | null): { tac?: string; observedAt?: string } {
  return report ? { tac: report.tac, observedAt: report.observed_at } : {};
}

/**
 * True when any SPECI at the station was observed in the last hour.
 *
 * @param cluster - Same-station cluster
 * @param nowMs - Clock
 * @returns Whether the Product filter "SPECI in last hour" keeps the row
 * @example
 * const _ = true;
 */
export function speciInLastHour(cluster: StationCluster, nowMs: number): boolean {
  const speci = latestReportForProduct(cluster, 'speci');
  if (!speci) {
    return false;
  }
  const observed = Date.parse(speci.report.observed_at);
  return Number.isFinite(observed) && nowMs - observed <= 3_600_000;
}

/**
 * Build one table row from a station cluster.
 *
 * @param cluster - Same-station cluster
 * @param nowMs - Clock
 * @param entry - Health overlay entry when the overlay is on
 * @returns Table row
 * @example
 * const _ = true;
 */
export function buildStationRow(
  cluster: StationCluster,
  nowMs: number,
  entry?: LiveMapHealthEntry,
): StationRow {
  const { report, product } = newestObservation(cluster);
  const tafReport = latestReportForProduct(cluster, 'taf')?.report ?? null;
  const obs = reportText(report);
  const taf = reportText(tafReport);
  const decoded = obs.tac === undefined ? null : decodeMetarFields(obs.tac);
  const forecast = tafInForce(taf.tac, taf.observedAt, nowMs);
  const observedMs = Date.parse(obs.observedAt ?? '');
  const trend = compareMetarTrendToTafOutlook(obs.tac, taf.tac);
  return {
    icao: cluster.stationKey,
    name: stationDisplayName(cluster.stationKey),
    observation: report,
    observationProduct: product,
    observedMs: Number.isFinite(observedMs) ? observedMs : null,
    decoded,
    age: observationAgeText(obs.observedAt, nowMs),
    flags: rowFlags(product, obs.tac, taf.tac),
    trend: trendText(obs.tac),
    taf: forecast,
    tafReport,
    agree: agreementText(decoded, forecast, trend.differs),
    nextTaf: nextTafText(taf.observedAt, nowMs),
    grade: entry ? entry.grade : null,
    speciInLastHour: speciInLastHour(cluster, nowMs),
  };
}

/**
 * Build table rows for every station point in the visible places.
 *
 * @param places - Visible places (area shapes are skipped)
 * @param nowMs - Clock
 * @param entries - Health overlay entries, or undefined when the overlay is off
 * @returns Rows in cluster order
 * @example
 * const _ = true;
 */
export function buildStationRows(
  places: readonly LivePlace[],
  nowMs: number,
  entries?: Map<string, LiveMapHealthEntry>,
): StationRow[] {
  return clusterByStation(places).map((cluster) =>
    buildStationRow(cluster, nowMs, entries?.get(cluster.stationKey.toUpperCase())),
  );
}
