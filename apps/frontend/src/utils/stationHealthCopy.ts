/**
 * Plain-language copy for the Station health shell tab.
 */

export const STATION_HEALTH_PAGE_TITLE = 'Station health';
export const STATION_HEALTH_INTRO =
  'Station-by-station Tier 1 WMO/ICAO metrics in a filterable matrix: one station per row and nine definite dimensions as columns (METAR/TAF availability and timeliness, TAC syntax, IWXXM XSD/Schematron, Annex 3 rule conformance). Sort, group by region or grade, hide columns, or pivot to metric rows. Tier 2 counts stay in an optional reference block only.';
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
export const STATION_HEALTH_METRICS_HEADING = 'Tier 1 metric definitions';
export const STATION_HEALTH_SUMMARY_HEADING = 'Summary';
export const STATION_HEALTH_SCORE_HELP_HEADING = 'How grades are built';
export const STATION_HEALTH_SCORE_HELP =
  'Tier 1 dimensions use published WMO/ICAO lines (CAR/CMO v1: ICAO 95 percent, WDQMS 80/30 bands, METAR timely within 6 minutes at T2I ingest, TAF 60-30 minutes before validity). Missing schedule rows show grey, not red. Timeliness with zero reports is n/a. Schematron scores store the pinned commit. Overall letter grades in the matrix are legacy rollups; the primary surface is Tier 1 only.';
export const STATION_HEALTH_TIER1_HEADING = 'Tier 1 (WMO / ICAO)';
export const STATION_HEALTH_TIER1_TABLE_CAPTION = 'Tier 1 station health matrix';
export const STATION_HEALTH_TIER1_SEARCH_LABEL = 'Station search';
export const STATION_HEALTH_TIER1_BAND_FILTER_LABEL = 'Band filter';
export const STATION_HEALTH_TIER1_BAND_METRIC_LABEL = 'Band applies to';
export const STATION_HEALTH_TIER1_GROUP_LABEL = 'Group by';
export const STATION_HEALTH_TIER1_LAYOUT_LABEL = 'Layout';
export const STATION_HEALTH_TIER2_SECONDARY_HEADING =
  'Tier 2 reference counts (not graded)';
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
export const STATION_HEALTH_STATS_EVAL = 'Live snapshot';
export const STATION_HEALTH_EVAL_DETAILS = 'Details';
export const STATION_HEALTH_EVAL_HIDE_DETAILS = 'Hide details';
export const STATION_HEALTH_SEARCH_LABEL = 'Station';
export const STATION_HEALTH_SEARCH_PLACEHOLDER = 'ICAO, name or list: TTPP, MZBZ, MK*';
export const STATION_HEALTH_SEARCH_HELP =
  'Type an ICAO id, a station name, or a comma list. A trailing * matches a prefix.';
export const STATION_HEALTH_STATS_GRADED = 'Stations graded';
export const STATION_HEALTH_STATS_MIX = 'Grade mix';
export const STATION_HEALTH_STATS_BELOW_LINE = 'Below ICAO 95 % line';
export const STATION_HEALTH_STATS_BELOW_LINE_HELP =
  'METAR availability under 95 percent in this window.';
export const STATION_HEALTH_STATS_SILENT = 'Silent';
export const STATION_HEALTH_STATS_SILENT_HELP =
  'Scheduled METARs expected, none received.';
export const STATION_HEALTH_DEFINITIONS_HEADING = 'Definitions and grading';
export const STATION_HEALTH_PANEL_LOADING = 'Loading station…';
export const STATION_HEALTH_PANEL_ERROR =
  'Station detail could not be loaded. Try again later.';
export const STATION_HEALTH_PANEL_SERIES_ERROR = 'Daily history is not available.';
export const STATION_HEALTH_PANEL_CLOSE = 'Close panel';
export const STATION_HEALTH_PANEL_LIVE_MAP = 'Live map ↗';
export const STATION_HEALTH_PANEL_GRADE_BY_WINDOW = 'Grade by window';
export const STATION_HEALTH_PANEL_SPARKLINE = '30-day METAR availability';
export const STATION_HEALTH_PANEL_DIMENSIONS = 'Tier 1 dimensions';
export const STATION_HEALTH_PANEL_PRODUCTS = 'Products';
export const STATION_HEALTH_PANEL_TIER2 = 'Tier 2 flags';
export const STATION_HEALTH_PANEL_TOP_ISSUES = 'Top issue codes';
export const STATION_HEALTH_PANEL_RECORDS = 'records';
export const STATION_HEALTH_PANEL_PROFILE = 'Profile';
export const STATION_HEALTH_PANEL_NO_WINDOW = 'No graded records in this window.';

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
