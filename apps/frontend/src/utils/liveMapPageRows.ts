/**
 * Stations of the Live map page and the cell texts of its tables, built
 * from the existing live-map station rows and METAR decode.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import type { LivePlace } from '@/models/liveMap';
import type { CloudLayer, DecodedMetar } from '@/utils/liveMapMetarDecode';
import { BETA_UTC_SUFFIX } from '@/utils/betaPagesCopy';
import {
  LMP_NO,
  LMP_SUB,
  LMP_UPDATED,
  LMP_WX_NONE,
  LMP_YES,
} from '@/utils/liveMapPageCopy';
import type { LmpHealth, LmpStation } from '@/utils/liveMapPageMetrics';
import { clusterByStation } from '@/utils/liveMapStationCluster';
import { buildStationRow, type StationRow } from '@/utils/liveMapStationRows';

/**
 * Stations in the places, with their health scores.
 *
 * @param places - Filtered places
 * @param health - Health scores by ICAO code
 * @param nowMs - Clock
 * @returns Stations sorted by ICAO code
 * @example
 * const _ = true;
 */
export function buildPageStations(
  places: readonly LivePlace[],
  health: ReadonlyMap<string, LmpHealth>,
  nowMs: number,
): LmpStation[] {
  return clusterByStation(places)
    .map((cluster) => {
      const row = buildStationRow(cluster, nowMs);
      return {
        code: cluster.stationKey,
        name: row.name,
        lat: cluster.latitude,
        lng: cluster.longitude,
        row,
        health: health.get(cluster.stationKey) ?? null,
      };
    })
    .sort((left, right) => left.code.localeCompare(right.code));
}

/**
 * Newest raw report of a station: the observation, else the TAF.
 *
 * @param row - Station row
 * @returns TAC text
 * @example
 * const _ = true;
 */
export function rawTac(row: StationRow): string {
  return row.observation?.tac ?? row.tafReport?.tac ?? '';
}

/**
 * Observation time as `1800Z`.
 *
 * @param row - Station row
 * @returns Text, or empty
 * @example
 * const _ = true;
 */
export function latestUtc(row: StationRow): string {
  if (row.observedMs === null) {
    return '';
  }
  const at = new Date(row.observedMs);
  const hh = String(at.getUTCHours()).padStart(2, '0');
  const mm = String(at.getUTCMinutes()).padStart(2, '0');
  return `${hh}${mm}Z`;
}

/**
 * Whole number with a thousands comma.
 *
 * @param value - Number
 * @returns Text
 */
function grouped(value: number): string {
  return value.toLocaleString('en-US');
}

/**
 * Weather cell: `None` or the decoded words.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function weatherCell(decoded: DecodedMetar | null): string {
  if (!decoded) {
    return '';
  }
  return decoded.weatherCodes.length === 0 ? LMP_WX_NONE : decoded.weather;
}

/**
 * Wind cell: `090 / 12`, `VRB / 3`, `090 / 12G25`.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function windCell(decoded: DecodedMetar | null): string {
  if (decoded?.windSpeedKt == null) {
    return '';
  }
  const dir =
    decoded.windDirectionDeg === null
      ? 'VRB'
      : String(decoded.windDirectionDeg).padStart(3, '0');
  const gust = decoded.windGustKt === null ? '' : `G${decoded.windGustKt}`;
  return `${dir} / ${decoded.windSpeedKt}${gust}`;
}

/**
 * Visibility cell: `≥ 10,000` or metres.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function visibilityCell(decoded: DecodedMetar | null): string {
  if (decoded?.visibilityM == null) {
    return '';
  }
  return decoded.visibilityM >= 10_000 ? '≥ 10,000' : grouped(decoded.visibilityM);
}

/**
 * Cloud cell: `FEW 2,000 · SCT 4,500`, `CAVOK`.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function cloudCell(decoded: DecodedMetar | null): string {
  if (!decoded) {
    return '';
  }
  if (decoded.cavok) {
    return 'CAVOK';
  }
  return decoded.cloudLayers
    .map(
      (layer: CloudLayer) =>
        `${layer.amount} ${grouped(layer.baseFt)}${layer.convective ? ` ${layer.convective}` : ''}`,
    )
    .join(' · ');
}

/**
 * Temperature cell: `31 / 24`.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function tempCell(decoded: DecodedMetar | null): string {
  if (decoded?.temperatureC == null) {
    return '';
  }
  const dew = decoded.dewPointC;
  return dew === null
    ? String(decoded.temperatureC)
    : `${decoded.temperatureC} / ${dew}`;
}

/**
 * QNH cell in hPa.
 *
 * @param decoded - Decoded METAR or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function qnhCell(decoded: DecodedMetar | null): string {
  return decoded?.qnhHpa == null ? '' : String(decoded.qnhHpa);
}

/**
 * TAF in force cell: `Yes`, `No`, or blank when no TAF.
 *
 * @param row - Station row
 * @returns Text
 * @example
 * const _ = true;
 */
export function tafCell(row: StationRow): string {
  if (!row.tafReport) {
    return '';
  }
  return row.taf.status === 'in-force' ? LMP_YES : LMP_NO;
}

/**
 * Age cell in whole minutes.
 *
 * @param row - Station row
 * @returns Text
 * @example
 * const _ = true;
 */
export function ageCell(row: StationRow): string {
  return row.age.minutes === null ? '' : String(row.age.minutes);
}

/**
 * Percent cell without the sign: `100`.
 *
 * @param value - Percent or null
 * @returns Text
 * @example
 * const _ = true;
 */
export function pctCell(value: number | null): string {
  return value === null ? '' : String(Math.round(value));
}

/**
 * Time of the newest report in the places, as `HH:MM`.
 *
 * @param places - Places
 * @returns Time, or empty when no report has a time
 * @example
 * const _ = true;
 */
export function newestReportTime(places: readonly LivePlace[]): string {
  let newest = Number.NEGATIVE_INFINITY;
  for (const place of places) {
    for (const report of place.reports) {
      const at = Date.parse(report.observed_at);
      if (at > newest) {
        newest = at;
      }
    }
  }
  if (!Number.isFinite(newest)) {
    return '';
  }
  return new Date(newest).toISOString().slice(11, 16);
}

/**
 * Line under the page title, with the data time when there is one.
 *
 * @param dataTime - `HH:MM` or empty
 * @returns Sub line
 * @example
 * const _ = true;
 */
export function pageSub(dataTime: string): string {
  return dataTime
    ? `${LMP_SUB} · ${LMP_UPDATED} ${dataTime} ${BETA_UTC_SUFFIX}`
    : LMP_SUB;
}
