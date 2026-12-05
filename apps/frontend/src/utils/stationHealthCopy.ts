/**
 * Plain-language copy for the Station health shell tab.
 */

export const STATION_HEALTH_PAGE_TITLE = 'Station health';
export const STATION_HEALTH_INTRO =
  'Station-by-station availability and quality for TAC reporters. Each station shows Tier 1 WMO/ICAO dimensions (availability, T2I-observed timeliness, TAC/IWXXM validity, Annex 3 rule checks) with source citations under the CAR/CMO profile. Legacy solidus and lint grades remain. Windows: 6 hours, 1 day, 1 month, and 3 months. Tier 2 items are counts only. Centennial proxies use live data when available.';
export const STATION_HEALTH_LOADING = 'Loading station health…';
export const STATION_HEALTH_LOAD_ERROR =
  'Station health could not be loaded. Try again later.';
export const STATION_HEALTH_EMPTY =
  'No station grades yet. Grades appear after ingest or convert records arrive.';
export const STATION_HEALTH_WINDOW_LABEL = 'Time window';
export const STATION_HEALTH_PRODUCT_LABEL = 'Product';
export const STATION_HEALTH_GRADE_LABEL = 'Grade';
export const STATION_HEALTH_REGION_LABEL = 'WMO region';
export const STATION_HEALTH_FILTER_ALL = 'All';
export const STATION_HEALTH_UNKNOWN_REGION = 'Unknown region';
export const STATION_HEALTH_COL_STATION = 'Station';
export const STATION_HEALTH_COL_REGION = 'WMO region';
export const STATION_HEALTH_COL_GRADE = 'Grade';
export const STATION_HEALTH_COL_AVAILABILITY = 'Availability';
export const STATION_HEALTH_COL_SOLIDUS = 'Solidus rate';
export const STATION_HEALTH_COL_MISSING = 'Missing digits';
export const STATION_HEALTH_COL_LINT = 'Lint severity';
export const STATION_HEALTH_COL_PRODUCTS = 'Products';
export const STATION_HEALTH_COL_MAINTENANCE = 'Maintenance tags';
export const STATION_HEALTH_COL_FORMATS = 'Formats';
export const STATION_HEALTH_COL_ISSUES = 'Issue ids';
export const STATION_HEALTH_COL_CENTENNIAL = 'Centennial proxies';
export const STATION_HEALTH_METRICS_HEADING = 'Metrics';
export const STATION_HEALTH_SUMMARY_HEADING = 'Summary';
export const STATION_HEALTH_SCORE_HELP_HEADING = 'How grades are built';
export const STATION_HEALTH_SCORE_HELP =
  'Tier 1 dimensions use published WMO/ICAO lines (CAR/CMO v1: ICAO 95 percent, WDQMS 80/30 bands, METAR timely within 6 minutes at T2I ingest, TAF 60-30 minutes before validity). Missing schedule rows show grey, not red. Timeliness with zero reports is n/a. Schematron scores store the pinned commit. Legacy letter grades still blend availability and solidus/lint quality. Tier 2 NIL/COR/AMD and maintenance figures are counts only. Composite weights and the 5 hPa/h pressure jump are T2I design choices, not standards.';
export const STATION_HEALTH_COL_TIER1 = 'Tier 1 dimensions';
export const STATION_HEALTH_TIER1_HEADING = 'Tier 1 (WMO / ICAO)';
export const STATION_HEALTH_INSUFFICIENT = 'Insufficient data';
export const STATION_HEALTH_NONE = 'None';
export const STATION_HEALTH_NA = '-';
export const STATION_HEALTH_EVAL_HEADING = 'Live evaluation';
export const STATION_HEALTH_EVAL_INTRO =
  'Latest live evaluation snapshot (about every 15 minutes). Counts cover the live cache, not the grade table time window.';
export const STATION_HEALTH_EVAL_LOADING = 'Loading live evaluation…';
export const STATION_HEALTH_EVAL_ERROR =
  'Live evaluation could not be loaded. Try again later.';
export const STATION_HEALTH_EVAL_EMPTY = 'No snapshot yet';
export const STATION_HEALTH_EVAL_PARTIAL = 'Partial decode';
export const STATION_HEALTH_EVAL_LINT = 'Lint';
export const STATION_HEALTH_EVAL_CONVERT_FAIL = 'Convert fail';
export const STATION_HEALTH_EVAL_IWXXM_PASS = 'IWXXM pass';
export const STATION_HEALTH_EVAL_IWXXM_FAIL = 'IWXXM fail';
export const STATION_HEALTH_EVAL_IWXXM_SKIP = 'IWXXM skip';
export const STATION_HEALTH_EVAL_TOP_CODES = 'Top lint codes';
export const STATION_HEALTH_EVAL_PRODUCTS = 'Products';
export const STATION_HEALTH_EVAL_COMPUTED_AT = 'Computed at';
export const STATION_HEALTH_EVAL_BREAKDOWN = 'Product failure breakdown';

/** Operator labels for WMO Regional Association ids. */
export const STATION_HEALTH_REGION_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: 'I', label: 'Region I - Africa' },
  { value: 'II', label: 'Region II - Asia' },
  { value: 'III', label: 'Region III - South America' },
  {
    value: 'IV',
    label: 'Region IV - North America, Central America and the Caribbean',
  },
  { value: 'V', label: 'Region V - South-West Pacific' },
  { value: 'VI', label: 'Region VI - Europe' },
  { value: 'unknown', label: STATION_HEALTH_UNKNOWN_REGION },
];

/**
 * Format a WMO region id for table display.
 *
 * @param region - Region id from the API
 * @returns Plain-language label
 * @example
 * const _ = true;
 */
export function formatStationHealthRegion(region: string | null | undefined): string {
  const key = (region ?? '').trim() || 'unknown';
  const match = STATION_HEALTH_REGION_OPTIONS.find((row) => row.value === key);
  return match?.label ?? STATION_HEALTH_UNKNOWN_REGION;
}

/**
 * Format a count map as compact operator text.
 *
 * @param counts - Tag or format counts
 * @returns Display string
 * @example
 * const _ = true;
 */
export function formatCountMap(
  counts: Record<string, number> | null | undefined,
): string {
  if (!counts) {
    return STATION_HEALTH_NONE;
  }
  const entries = Object.entries(counts).filter(([, value]) => value > 0);
  if (entries.length === 0) {
    return STATION_HEALTH_NONE;
  }
  return entries.map(([key, value]) => `${key} ${value}`).join(', ');
}

/**
 * Format a numeric component for the selected window, or a dash when missing.
 *
 * @param value - Score or rate
 * @param digits - Fraction digits
 * @returns Display string
 * @example
 * const _ = true;
 */
export function formatComponentScore(
  value: number | null | undefined,
  digits = 1,
): string {
  if (value == null || Number.isNaN(value)) {
    return STATION_HEALTH_NA;
  }
  return value.toFixed(digits);
}
