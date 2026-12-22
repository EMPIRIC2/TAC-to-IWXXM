/**
 * Test data for the Station health Beta page: overview, stations,
 * schedules and incidents in the API shape.
 * [Corpus: tests] [Corpus: api]
 */

import type {
  HealthIncident,
  HealthOverview,
  HealthSchedule,
  HealthStation,
} from '@/utils/stationHealthOverviewApi';

const FULL = {
  metar_availability: 99,
  metar_timeliness: 98,
  taf_availability: 97,
  taf_timeliness: 96,
  tac_syntax_validity: 100,
  iwxxm_xsd_pass: 100,
  iwxxm_schematron_pass: 99,
  metar_rule_conformance: 99,
  taf_rule_conformance: 98,
};

/**
 * One station row; met everything unless changed.
 *
 * @param icao - ICAO id
 * @param over - Changes
 * @returns Station
 * @example
 * const _ = true;
 */
export function station(
  icao: string,
  over: Partial<HealthStation> = {},
): HealthStation {
  return {
    icao,
    name: `${icao} Airport`,
    country: 'Trinidad and Tobago',
    icao_region: 'CAR',
    wmo_region: 'IV',
    cmo_member: true,
    metrics: { ...FULL },
    reporting_met: true,
    quality_met: true,
    wmo_met: true,
    lowest: { metric_id: 'taf_timeliness', pct: 96 },
    received: 1488,
    converted_pct: 100,
    errors: 0,
    warnings: 12,
    top_issue: null,
    has_schedule: true,
    ...over,
  };
}

/** Three stations: TTPP fails TAF timeliness, TAPA has converter errors, TBPB met. */
export const STATIONS: HealthStation[] = [
  station('TTPP', {
    name: 'Piarco',
    metrics: { ...FULL, taf_timeliness: 0 },
    reporting_met: false,
    wmo_met: false,
    lowest: { metric_id: 'taf_timeliness', pct: 0 },
  }),
  station('TAPA', {
    name: 'V.C. Bird',
    country: 'Antigua and Barbuda',
    metrics: { ...FULL, tac_syntax_validity: 93.25, taf_availability: null },
    quality_met: false,
    wmo_met: false,
    lowest: { metric_id: 'tac_syntax_validity', pct: 93.25 },
    errors: 4,
    converted_pct: 92.5,
    top_issue: 'Visibility group format',
    has_schedule: false,
  }),
  station('TBPB', { name: 'Grantley Adams', country: 'Barbados', received: 1502 }),
];

/**
 * Overview answer.
 *
 * @param over - Changes
 * @returns Overview
 * @example
 * const _ = true;
 */
export function overview(over: Partial<HealthOverview> = {}): HealthOverview {
  return {
    window: '30d',
    range: { start: '2026-11-17T00:00:00Z', end: '2026-12-17T00:00:00Z' },
    computed_at: '2026-12-16T18:00:00Z',
    target_pct: 95,
    target_note: 'Confirm CAR / CMO target',
    cmo_criteria: { label: 'CMO criteria', configured: false, note: 'To confirm' },
    schematron_in_monitoring: false,
    stations: STATIONS,
    summary: {
      station_count: 3,
      met_count: 1,
      reporting_met_count: 2,
      quality_met_count: 2,
      error_total: 4,
      error_station_count: 1,
      worst_error_station: 'TAPA',
    },
    needs_action: {
      below_target: [{ icao: 'TTPP', metric_id: 'taf_timeliness', pct: 0 }],
      stations_without_schedule: 12,
      open_incidents: 1,
      schematron_not_run: true,
    },
    countries: ['Antigua and Barbuda', 'Barbados', 'Trinidad and Tobago'],
    ...over,
  };
}

/**
 * Saved schedule.
 *
 * @param icao - ICAO id
 * @param over - Changes
 * @returns Schedule
 * @example
 * const _ = true;
 */
export function schedule(
  icao: string,
  over: Partial<HealthSchedule> = {},
): HealthSchedule {
  return {
    icao,
    metar_interval_minutes: 30,
    operating: 'F',
    operating_hours_utc: null,
    taf_type_hours: 24,
    updated_at: '2026-12-16T12:00:00Z',
    source: 'operator',
    set_by_me: true,
    ...over,
  };
}

/**
 * Saved incident.
 *
 * @param id - Incident id
 * @param over - Changes
 * @returns Incident
 * @example
 * const _ = true;
 */
export function incident(
  id: string,
  over: Partial<HealthIncident> = {},
): HealthIncident {
  return {
    id,
    icao: 'TTPP',
    metric_id: 'taf_timeliness',
    title: 'TAF late',
    detail: 'Link down',
    corrective_action: 'Backup line',
    status: 'open',
    opened_at: '2026-12-16T12:00:00Z',
    opened_by_me: true,
    closed_at: null,
    ...over,
  };
}
