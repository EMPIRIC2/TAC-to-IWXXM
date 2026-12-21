/**
 * Types of the Station health overview API, kept apart from the client so
 * the normaliser and the page copy do not import the client.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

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
