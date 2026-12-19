/**
 * Make the Station health overview answer safe for the page: text fields
 * that are null or missing become empty text, counts become 0, lists become
 * empty, and every percent is a number from 0 to 100 (or null when the
 * metric does not apply). The page then never calls a text method on null.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import type {
  HealthMetricId,
  HealthOverview,
  HealthStation,
} from './stationHealthOverviewApi';

/** The nine metric ids, in API order. */
const METRIC_IDS: readonly HealthMetricId[] = [
  'metar_availability',
  'metar_timeliness',
  'taf_availability',
  'taf_timeliness',
  'tac_syntax_validity',
  'iwxxm_xsd_pass',
  'iwxxm_schematron_pass',
  'metar_rule_conformance',
  'taf_rule_conformance',
];

/** Loose object read from JSON. */
type Loose = Record<string, unknown>;

/**
 * Read an object, or an empty one.
 *
 * @param v - Any value
 * @returns The object, or `{}`
 * @example
 * const _ = true;
 */
function obj(v: unknown): Loose {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Loose) : {};
}

/**
 * Read text, or a fallback.
 *
 * @param v - Any value
 * @param fallback - Text when `v` is not text
 * @returns Text
 * @example
 * const _ = true;
 */
export function safeText(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

/**
 * Put text from people or the API between Unicode isolate marks (FSI and
 * PDI), for places that cannot hold a `<bdi>` element, such as an
 * `<option>`. Empty text stays empty.
 *
 * @param text - Text such as a station name
 * @returns Isolated text
 * @example
 * const _ = true;
 */
export function isolateText(text: string): string {
  return text ? `\u2068${text}\u2069` : '';
}

/**
 * Read a finite number, or a fallback.
 *
 * @param v - Any value
 * @param fallback - Number when `v` is not a finite number
 * @returns Number
 * @example
 * const _ = true;
 */
function count(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/**
 * Read a percent and keep it from 0 to 100; null when it is not a number.
 *
 * @param v - Any value
 * @returns Percent from 0 to 100, or null
 * @example
 * const _ = true;
 */
export function clampPct(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    return null;
  }
  return Math.min(100, Math.max(0, v));
}

/**
 * Read a list, or an empty one.
 *
 * @param v - Any value
 * @returns The list, or `[]`
 * @example
 * const _ = true;
 */
function list(v: unknown): unknown[] {
  return Array.isArray(v) ? (v as unknown[]) : [];
}

/**
 * Whether a value is one of the nine metric ids.
 *
 * @param v - Any value
 * @returns True for a known metric id
 * @example
 * const _ = true;
 */
function isMetric(v: unknown): v is HealthMetricId {
  return METRIC_IDS.includes(v as HealthMetricId);
}

/**
 * Text of the most common note: its label, else its code, else null.
 *
 * @param v - Wire value: object, text or null
 * @returns Text or null
 * @example
 * const _ = true;
 */
function topIssue(v: unknown): string | null {
  if (typeof v === 'string') {
    return v || null;
  }
  const issue = obj(v);
  return safeText(issue.label) || safeText(issue.code) || null;
}

/**
 * Weakest metric, or null when it is missing or not valid.
 *
 * @param v - Wire value
 * @returns Metric and percent, or null
 * @example
 * const _ = true;
 */
function lowest(v: unknown): HealthStation['lowest'] {
  const item = obj(v);
  const pct = clampPct(item.pct);
  return isMetric(item.metric_id) && pct !== null
    ? { metric_id: item.metric_id, pct }
    : null;
}

/**
 * The nine metrics, each a percent from 0 to 100 or null.
 *
 * @param v - Wire value
 * @returns Metrics
 * @example
 * const _ = true;
 */
function metrics(v: unknown): HealthStation['metrics'] {
  const raw = obj(v);
  return Object.fromEntries(
    METRIC_IDS.map((id) => [id, clampPct(raw[id])]),
  ) as HealthStation['metrics'];
}

/**
 * Make one API station row safe for the page.
 *
 * @param v - Row from the API
 * @returns Row with text, counts, percents and flags
 * @example
 * const _ = true;
 */
export function normalizeStation(v: unknown): HealthStation {
  const raw = obj(v);
  return {
    icao: safeText(raw.icao).toUpperCase(),
    name: safeText(raw.name),
    country: safeText(raw.country),
    icao_region: safeText(raw.icao_region),
    wmo_region: safeText(raw.wmo_region),
    cmo_member: raw.cmo_member === true,
    metrics: metrics(raw.metrics),
    reporting_met: raw.reporting_met === true,
    quality_met: raw.quality_met === true,
    wmo_met: raw.wmo_met === true,
    lowest: lowest(raw.lowest),
    received: count(raw.received),
    converted_pct: clampPct(raw.converted_pct),
    errors: count(raw.errors),
    warnings: count(raw.warnings),
    top_issue: topIssue(raw.top_issue),
    has_schedule: raw.has_schedule === true,
  };
}

/**
 * Counts over all stations, with 0 for a missing count.
 *
 * @param v - Wire value
 * @returns Summary
 * @example
 * const _ = true;
 */
function summary(v: unknown): HealthOverview['summary'] {
  const raw = obj(v);
  return {
    station_count: count(raw.station_count),
    met_count: count(raw.met_count),
    reporting_met_count: count(raw.reporting_met_count),
    quality_met_count: count(raw.quality_met_count),
    error_total: count(raw.error_total),
    error_station_count: count(raw.error_station_count),
    worst_error_station: safeText(raw.worst_error_station) || null,
  };
}

/**
 * One below-target item, or null when it is not valid.
 *
 * @param v - Wire value
 * @returns Item or null
 * @example
 * const _ = true;
 */
function belowItem(
  v: unknown,
): HealthOverview['needs_action']['below_target'][number] | null {
  const raw = obj(v);
  const icao = safeText(raw.icao).toUpperCase();
  const pct = clampPct(raw.pct);
  return icao && isMetric(raw.metric_id) && pct !== null
    ? { icao, metric_id: raw.metric_id, pct }
    : null;
}

/**
 * Work items, with safe counts and only valid below-target items.
 *
 * @param v - Wire value
 * @returns Needs action
 * @example
 * const _ = true;
 */
function needsAction(v: unknown): HealthOverview['needs_action'] {
  const raw = obj(v);
  return {
    below_target: list(raw.below_target)
      .map(belowItem)
      .filter((b) => b !== null),
    stations_without_schedule: count(raw.stations_without_schedule),
    open_incidents: count(raw.open_incidents),
    schematron_not_run: raw.schematron_not_run === true,
  };
}

/**
 * Make the whole overview answer safe for the page.
 *
 * @param v - Answer from the API
 * @param defaults - Target note and CMO texts when the API sends none
 * @returns Overview
 * @example
 * const _ = true;
 */
export function normalizeOverview(
  v: unknown,
  defaults: { targetNote: string; cmoLabel: string; cmoNote: string },
): HealthOverview {
  const raw = obj(v);
  const range = obj(raw.range);
  const cmo = obj(raw.cmo_criteria);
  return {
    window: safeText(raw.window),
    range: { start: safeText(range.start), end: safeText(range.end) },
    computed_at: safeText(raw.computed_at),
    target_pct: clampPct(raw.target_pct) ?? 95,
    target_note: safeText(raw.target_note, defaults.targetNote),
    cmo_criteria: {
      label: safeText(cmo.label, defaults.cmoLabel),
      configured: cmo.configured === true,
      note: safeText(cmo.note, defaults.cmoNote),
    },
    schematron_in_monitoring: raw.schematron_in_monitoring === true,
    stations: list(raw.stations)
      .map(normalizeStation)
      .filter((s) => s.icao !== ''),
    summary: summary(raw.summary),
    needs_action: needsAction(raw.needs_action),
    countries: list(raw.countries).filter(
      (c): c is string => typeof c === 'string' && c !== '',
    ),
  };
}
