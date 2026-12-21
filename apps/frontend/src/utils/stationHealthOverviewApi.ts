/**
 * Station health Beta page API: overview, expected schedules, incidents and
 * the audit report file. Paths are relative to `/api/v1`.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import { betaJson, betaQuery, betaRequest } from './betaApi';
import { SH } from './stationHealthPageCopy';
import { normalizeOverview } from './stationHealthPageNormalize';

/**
 * The nine station metrics, as the API names them.
 * @example
 * const _ = true;
 */
export type HealthMetricId =
  | 'metar_availability'
  | 'metar_timeliness'
  | 'taf_availability'
  | 'taf_timeliness'
  | 'tac_syntax_validity'
  | 'iwxxm_xsd_pass'
  | 'iwxxm_schematron_pass'
  | 'metar_rule_conformance'
  | 'taf_rule_conformance';

/**
 * Period of the overview.
 * @example
 * const _ = true;
 */
export type HealthWindow = '6h' | '1d' | '30d' | '90d';

/**
 * One station row of the overview.
 * @example
 * const _ = true;
 */
export interface HealthStation {
  /** ICAO location indicator. */
  icao: string;
  /** Aerodrome name. */
  name: string;
  /** Country name. */
  country: string;
  /** ICAO region group, such as CAR. */
  icao_region: string;
  /** WMO Regional Association, such as IV. */
  wmo_region: string;
  /** Whether the station is in the CMO member list. */
  cmo_member: boolean;
  /** Percent per metric; null when the metric does not apply. */
  metrics: Record<HealthMetricId, number | null>;
  /** Availability and timeliness at or above the target. */
  reporting_met: boolean;
  /** TAC syntax and IWXXM checks at or above the target. */
  quality_met: boolean;
  /** Reporting and quality both met. */
  wmo_met: boolean;
  /** Weakest metric, or null when none applies. */
  lowest: { metric_id: HealthMetricId; pct: number } | null;
  /** Reports received in the period. */
  received: number;
  /** Share of received reports that produced IWXXM. */
  converted_pct: number | null;
  /** Reports that could not be converted. */
  errors: number;
  /** Reports converted with a warning. */
  warnings: number;
  /** Note raised most often (its label, else its code). */
  top_issue: string | null;
  /** Whether an expected schedule is set. */
  has_schedule: boolean;
}

/**
 * Overview answer.
 * @example
 * const _ = true;
 */
export interface HealthOverview {
  /** Window asked for. */
  window: string;
  /** Start and end of the period (ISO 8601). */
  range: { start: string; end: string };
  /** When the numbers were computed. */
  computed_at: string;
  /** Target percent. */
  target_pct: number;
  /** Owner to-do note for the target. */
  target_note: string;
  /** CMO criteria settings. */
  cmo_criteria: { label: string; configured: boolean; note: string };
  /** Whether monitoring runs the IWXXM Schematron rules. */
  schematron_in_monitoring: boolean;
  /** Station rows. */
  stations: HealthStation[];
  /** Counts over all stations. */
  summary: {
    /** Number of stations. */
    station_count: number;
    /** Stations that met WMO standards. */
    met_count: number;
    /** Stations that met reporting. */
    reporting_met_count: number;
    /** Stations that met quality. */
    quality_met_count: number;
    /** Converter errors. */
    error_total: number;
    /** Stations with converter errors. */
    error_station_count: number;
    /** Station with most errors. */
    worst_error_station: string | null;
  };
  /** Work items. */
  needs_action: {
    /** Metrics below the target. */
    below_target: { icao: string; metric_id: HealthMetricId; pct: number }[];
    /** Stations with no expected schedule. */
    stations_without_schedule: number;
    /** Open incidents. */
    open_incidents: number;
    /** Whether monitoring does not run Schematron. */
    schematron_not_run: boolean;
  };
  /** Country names for the filter. */
  countries: string[];
}

/**
 * Query of the overview.
 * @example
 * const _ = true;
 */
export interface HealthOverviewQuery {
  /** Window, when no custom range. */
  window?: HealthWindow;
  /** Custom range start, YYYY-MM-DD. */
  from?: string;
  /** Custom range end, YYYY-MM-DD. */
  to?: string;
  /** metar, taf or empty for both. */
  product?: string;
}

/**
 * Load the overview.
 *
 * @param query - Window or range, product
 * @param signal - Abort signal
 * @param token - Bearer token, if signed in (a 401 then means the session ended)
 * @returns Overview, made safe by {@link normalizeOverview}
 * @example
 * const _ = true;
 */
export async function fetchHealthOverview(
  query: HealthOverviewQuery,
  signal?: AbortSignal,
  token?: string,
): Promise<HealthOverview> {
  const qs = betaQuery({ ...query, limit: 5000 });
  const answer = await betaJson<unknown>(`/station-health/overview${qs}`, {
    signal,
    token,
  });
  return normalizeOverview(answer, {
    targetNote: SH.defaultTargetNote,
    cmoLabel: SH.defaultCmoLabel,
    cmoNote: SH.defaultCmoNote,
  });
}

/**
 * Expected schedule of one station.
 * @example
 * const _ = true;
 */
export interface HealthSchedule {
  /** ICAO location indicator. */
  icao: string;
  /** Minutes between METARs. */
  metar_interval_minutes: 30 | 60;
  /** F full time, P part time. */
  operating: 'F' | 'P';
  /** Operating hours UTC as [start, end] hour pairs, or null. */
  operating_hours_utc: [number, number][] | null;
  /** TAF type in hours, or null for no TAF. */
  taf_type_hours: 9 | 24 | 30 | null;
  /** operator (set on this page) or registry (from the station list). */
  source: 'operator' | 'registry';
  /** When it was last changed, or null. */
  updated_at: string | null;
  /** Whether the signed-in operator set it. */
  set_by_me: boolean;
}

/**
 * Body of a schedule save.
 * @example
 * const _ = true;
 */
export type HealthScheduleBody = Pick<
  HealthSchedule,
  'metar_interval_minutes' | 'operating' | 'operating_hours_utc' | 'taf_type_hours'
>;

/**
 * Load all schedules.
 *
 * @param token - Bearer token, if signed in
 * @param signal - Abort signal
 * @returns Schedules
 * @example
 * const _ = true;
 */
export async function fetchSchedules(
  token?: string,
  signal?: AbortSignal,
): Promise<HealthSchedule[]> {
  const answer = await betaJson<{ schedules: HealthSchedule[] }>(
    '/station-health/schedules',
    {
      token,
      signal,
    },
  );
  return answer.schedules;
}

/**
 * Save the schedule of a station.
 *
 * @param icao - Station
 * @param body - Schedule
 * @param token - Bearer token
 * @returns Saved schedule
 * @example
 * const _ = true;
 */
export function saveSchedule(
  icao: string,
  body: HealthScheduleBody,
  token: string,
): Promise<HealthSchedule> {
  return betaJson<HealthSchedule>(
    `/station-health/schedules/${encodeURIComponent(icao)}`,
    {
      method: 'PATCH',
      token,
      body,
    },
  );
}

/**
 * Delete the schedule of a station.
 *
 * @param icao - Station
 * @param token - Bearer token
 * @returns Nothing
 * @example
 * const _ = true;
 */
export async function deleteSchedule(icao: string, token: string): Promise<void> {
  await betaJson<unknown>(`/station-health/schedules/${encodeURIComponent(icao)}`, {
    method: 'DELETE',
    token,
  });
}

/**
 * One incident.
 * @example
 * const _ = true;
 */
export interface HealthIncident {
  /** Incident id. */
  id: string;
  /** Station. */
  icao: string;
  /** Metric below target. */
  metric_id: HealthMetricId;
  /** Short title. */
  title: string;
  /** What happened. */
  detail: string;
  /** What was done. */
  corrective_action: string;
  /** open or closed. */
  status: 'open' | 'closed';
  /** When it was opened. */
  opened_at: string;
  /** Whether the signed-in operator opened it. */
  opened_by_me: boolean;
  /** When it was closed, or null. */
  closed_at: string | null;
}

/**
 * Status filter of the incident log.
 * @example
 * const _ = true;
 */
export type HealthIncidentStatus = 'open' | 'closed' | 'all';

/**
 * Body of a new incident.
 * @example
 * const _ = true;
 */
export type HealthIncidentBody = Pick<
  HealthIncident,
  'icao' | 'metric_id' | 'title' | 'detail' | 'corrective_action'
>;

/**
 * Body of an incident change.
 * @example
 * const _ = true;
 */
export type HealthIncidentPatch = Partial<
  Pick<HealthIncident, 'detail' | 'corrective_action' | 'status'>
>;

/**
 * Load incidents.
 *
 * @param status - open, closed or all
 * @param token - Bearer token, if signed in
 * @param signal - Abort signal
 * @returns Incidents
 * @example
 * const _ = true;
 */
export async function fetchIncidents(
  status: HealthIncidentStatus,
  token?: string,
  signal?: AbortSignal,
): Promise<HealthIncident[]> {
  const answer = await betaJson<{ incidents: HealthIncident[] }>(
    `/station-health/incidents${betaQuery({ status })}`,
    { token, signal },
  );
  return answer.incidents;
}

/**
 * Open an incident.
 *
 * @param body - Incident
 * @param token - Bearer token
 * @returns Created incident
 * @example
 * const _ = true;
 */
export function createIncident(
  body: HealthIncidentBody,
  token: string,
): Promise<HealthIncident> {
  return betaJson<HealthIncident>('/station-health/incidents', {
    method: 'POST',
    token,
    body,
  });
}

/**
 * Change an incident (opener only).
 *
 * @param id - Incident id
 * @param body - Changes
 * @param token - Bearer token
 * @returns Changed incident
 * @example
 * const _ = true;
 */
export function updateIncident(
  id: string,
  body: HealthIncidentPatch,
  token: string,
): Promise<HealthIncident> {
  return betaJson<HealthIncident>(
    `/station-health/incidents/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      token,
      body,
    },
  );
}

/**
 * Audit report settings.
 * @example
 * const _ = true;
 */
export interface AuditReportQuery {
  /** 30d or 90d (the store keeps 90 days). */
  window: '30d' | '90d';
  /** pdf or csv. */
  format: 'pdf' | 'csv';
  /** Measures to report against. */
  measures: string[];
  /** Parts to include. */
  include: string[];
}

/**
 * Read the file name from a Content-Disposition header.
 *
 * @param header - Header value or null
 * @param fallback - Name when the header has none
 * @returns File name
 * @example
 * const _ = true;
 */
export function fileNameFromDisposition(
  header: string | null,
  fallback: string,
): string {
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(header ?? '')?.[1];
  if (star !== undefined) {
    return decodeURIComponent(star.trim().replace(/^"|"$/g, ''));
  }
  const plain = /filename="?([^";]+)"?/i.exec(header ?? '')?.[1];
  return plain === undefined ? fallback : plain.trim();
}

/**
 * Download the audit report file.
 *
 * @param query - Window, format, measures, parts
 * @param token - Bearer token, if signed in
 * @returns File content and name
 * @example
 * const _ = true;
 */
export async function fetchAuditReport(
  query: AuditReportQuery,
  token?: string,
): Promise<{ blob: Blob; filename: string }> {
  const qs = betaQuery({
    window: query.window,
    format: query.format,
    measures: query.measures.join(','),
    include: query.include.join(','),
  });
  const response = await betaRequest(`/station-health/audit-report${qs}`, {
    token,
    timeoutMs: 120_000,
  });
  const filename = fileNameFromDisposition(
    response.headers.get('Content-Disposition'),
    `station-health-audit-${query.window}.${query.format}`,
  );
  return { blob: await response.blob(), filename };
}
