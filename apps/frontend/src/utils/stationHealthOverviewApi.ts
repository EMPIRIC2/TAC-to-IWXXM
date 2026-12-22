/**
 * Station health Beta page API: overview, expected schedules, incidents and
 * the audit report file. Paths are relative to `/api/v1`.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import { betaJson, betaQuery, betaRequest } from './betaApi';
import { SH } from './stationHealthPageCopy';
import { normalizeOverview } from './stationHealthPageNormalize';

import type {
  HealthMetricId,
  HealthWindow,
  HealthOverview,
} from './stationHealthTypes';

export type {
  HealthMetricId,
  HealthWindow,
  HealthStation,
  HealthOverview,
} from './stationHealthTypes';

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
