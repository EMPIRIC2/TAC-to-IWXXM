/**
 * Station health per-station API clients: typeahead search and Tier 1 series.
 * [Corpus: api §Station health] [Corpus: product §F39]
 */

import { apiUrl } from './apiBase';

/** Tier 1 metric ids accepted by the series route. */
export const STATION_HEALTH_SERIES_METRICS = [
  'metar_availability',
  'metar_timeliness',
  'taf_availability',
  'taf_timeliness',
  'tac_syntax_validity',
  'iwxxm_xsd_pass',
  'iwxxm_schematron_pass',
  'metar_rule_conformance',
  'taf_rule_conformance',
] as const;

/**
 * Type `StationHealthSeriesMetric`.
 * @example
 * const _ = true;
 */
export type StationHealthSeriesMetric = (typeof STATION_HEALTH_SERIES_METRICS)[number];

/**
 * One typeahead hit from GET `/station-health/stations`.
 * @example
 * const _ = true;
 */
export interface StationHealthStationSearchItem {
  icao: string;
  name?: string | null;
  wmo_region?: string | null;
  overall_grade?: string | null;
}

/**
 * Response for GET `/station-health/stations?q=`.
 * @example
 * const _ = true;
 */
export interface StationHealthStationSearchResponse {
  stations: StationHealthStationSearchItem[];
}

/**
 * One bucket of a Tier 1 series.
 * @example
 * const _ = true;
 */
export interface StationHealthSeriesPoint {
  t: string;
  score_pct?: number | null;
  band: string;
  numerator: number;
  denominator: number;
}

/**
 * Response for GET `/station-health/{icao}/series`.
 * @example
 * const _ = true;
 */
export interface StationHealthSeriesResponse {
  icao: string;
  metric: string;
  window: string;
  bucket: string;
  computed_at: string;
  points: StationHealthSeriesPoint[];
}

/**
 * Query parameters for the series client.
 * @example
 * const _ = true;
 */
export interface StationHealthSeriesParams {
  metric: StationHealthSeriesMetric;
  window?: '6h' | '1d' | '30d' | '90d';
  bucket?: '1h' | '1d';
  signal?: AbortSignal;
}

const ICAO_RE = /^[A-Z][A-Z0-9]{3}$/;

/**
 * Normalise and validate an ICAO id for path use.
 *
 * @param icao - Raw ICAO id
 * @returns Upper-case ICAO id
 * @throws Error when the id is not four ICAO characters
 */
function icaoPath(icao: string): string {
  const code = icao.trim().toUpperCase();
  if (!ICAO_RE.test(code)) {
    throw new Error('station-health requires a valid ICAO code');
  }
  return code;
}

/**
 * Search stations by ICAO prefix or name fragment (typeahead).
 *
 * @param query - 1-32 character search text
 * @param options - Optional result limit and abort signal
 * @returns Ordered station hits with the 6h overall grade
 * @example
 * const _ = true;
 */
export async function fetchStationHealthStationSearch(
  query: string,
  options: { limit?: number; signal?: AbortSignal } = {},
): Promise<StationHealthStationSearchResponse> {
  const q = query.trim().slice(0, 32);
  if (!q) {
    return { stations: [] };
  }
  const params = new URLSearchParams({ q });
  if (options.limit != null) {
    params.set('limit', String(options.limit));
  }
  const response = await fetch(
    apiUrl(`/station-health/stations?${params.toString()}`),
    {
      method: 'GET',
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new Error(`station-health station search failed: ${response.status}`);
  }
  return response.json() as Promise<StationHealthStationSearchResponse>;
}

/**
 * Fetch one Tier 1 metric as a bucketed series for a station.
 *
 * @param icao - ICAO id
 * @param params - Metric, window, bucket and abort signal
 * @returns Series payload with a fixed-length point list
 * @example
 * const _ = true;
 */
export async function fetchStationHealthSeries(
  icao: string,
  params: StationHealthSeriesParams,
): Promise<StationHealthSeriesResponse> {
  const code = icaoPath(icao);
  const query = new URLSearchParams({ metric: params.metric });
  if (params.window) {
    query.set('window', params.window);
  }
  if (params.bucket) {
    query.set('bucket', params.bucket);
  }
  const response = await fetch(
    apiUrl(`/station-health/${code}/series?${query.toString()}`),
    { method: 'GET', signal: params.signal },
  );
  if (!response.ok) {
    throw new Error(`station-health series failed: ${response.status}`);
  }
  return response.json() as Promise<StationHealthSeriesResponse>;
}
