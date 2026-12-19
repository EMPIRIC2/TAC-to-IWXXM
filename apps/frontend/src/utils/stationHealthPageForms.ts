/**
 * Station health Beta page forms: schedule and incident drafts, their
 * inline checks, API bodies, and API errors in words.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: ui-style §Forms]
 */

import { BetaApiError } from './betaApi';
import type {
  HealthIncident,
  HealthMetricId,
  HealthSchedule,
  HealthScheduleBody,
} from './stationHealthOverviewApi';
import { fill } from './stationHealthPageCopy';
import { SH_API_ERRORS, SH_INCIDENT, SH_SCHEDULE } from './stationHealthPageCopyForms';

/**
 * Words for a failed API call. A 401 means "session ended" only when a
 * token was sent; without one it asks the guest to sign in. A 409 (the
 * incident limits) shows the API's own sentence.
 *
 * @param error - Caught value
 * @param tokenSent - Whether the call sent a Bearer token
 * @returns Message for the operator
 * @example
 * const _ = true;
 */
export function apiErrorText(error: unknown, tokenSent = true): string {
  const status = error instanceof BetaApiError ? error.status : 0;
  const detail = error instanceof Error ? error.message : '';
  const known: Record<number, string> = {
    0: SH_API_ERRORS.e0,
    400: SH_API_ERRORS.e400,
    401: tokenSent ? SH_API_ERRORS.e401 : SH_API_ERRORS.e401Guest,
    403: SH_API_ERRORS.e403,
    404: SH_API_ERRORS.e404,
    409: detail ? SH_API_ERRORS.e409 : SH_API_ERRORS.e409Fallback,
    413: SH_API_ERRORS.e413,
    422: SH_API_ERRORS.e422,
  };
  return fill(known[status] ?? SH_API_ERRORS.other, { detail });
}

/**
 * Schedule form values.
 * @example
 * const _ = true;
 */
export interface ScheduleDraft {
  /** Station. */
  icao: string;
  /** Minutes between METARs. */
  interval: '30' | '60';
  /** F full time, P part time. */
  operating: 'F' | 'P';
  /** Start hour text. */
  from: string;
  /** End hour text. */
  to: string;
  /** TAF hours text, or empty for no TAF. */
  taf: '' | '9' | '24' | '30';
}

/**
 * Inline errors of a form, by field.
 * @example
 * const _ = true;
 */
export type FormErrors = Partial<Record<string, string>>;

/**
 * Empty schedule form for a station.
 *
 * @param icao - Station, or empty
 * @returns Draft
 * @example
 * const _ = true;
 */
export function emptyScheduleDraft(icao: string): ScheduleDraft {
  return { icao, interval: '30', operating: 'F', from: '', to: '', taf: '24' };
}

/**
 * Form values of a saved schedule.
 *
 * @param s - Saved schedule
 * @returns Draft
 * @example
 * const _ = true;
 */
export function draftFromSchedule(s: HealthSchedule): ScheduleDraft {
  const hours = s.operating_hours_utc?.[0];
  return {
    icao: s.icao,
    interval: s.metar_interval_minutes === 60 ? '60' : '30',
    operating: s.operating,
    from: hours ? String(hours[0]) : '',
    to: hours ? String(hours[1]) : '',
    taf:
      s.taf_type_hours === null
        ? ''
        : (String(s.taf_type_hours) as ScheduleDraft['taf']),
  };
}

/**
 * Whole hour in a range, or null.
 *
 * @param text - Field text
 * @param min - Smallest hour
 * @param max - Largest hour
 * @returns Hour or null
 * @example
 * const _ = true;
 */
function hour(text: string, min: number, max: number): number | null {
  const n = /^\d{1,2}$/.test(text.trim()) ? Number(text) : Number.NaN;
  return n >= min && n <= max ? n : null;
}

/**
 * Inline errors of a schedule form.
 *
 * @param d - Draft
 * @returns Errors by field (icao, from, to)
 * @example
 * const _ = true;
 */
export function scheduleErrors(d: ScheduleDraft): FormErrors {
  const errors: FormErrors = {};
  if (!d.icao) {
    errors.icao = SH_SCHEDULE.needStation;
  }
  if (d.operating === 'P') {
    const from = hour(d.from, 0, 23);
    const to = hour(d.to, 1, 24);
    if (from === null) {
      errors.from = SH_SCHEDULE.badFrom;
    }
    if (to === null) {
      errors.to = SH_SCHEDULE.badTo;
    } else if (from !== null && to <= from) {
      errors.to = SH_SCHEDULE.badOrder;
    }
  }
  return errors;
}

/**
 * API body of a schedule form.
 *
 * @param d - Checked draft
 * @returns Body
 * @example
 * const _ = true;
 */
export function scheduleBody(d: ScheduleDraft): HealthScheduleBody {
  return {
    metar_interval_minutes: d.interval === '60' ? 60 : 30,
    operating: d.operating,
    operating_hours_utc: d.operating === 'P' ? [[Number(d.from), Number(d.to)]] : null,
    taf_type_hours: d.taf ? (Number(d.taf) as 9 | 24 | 30) : null,
  };
}

/**
 * One-line summary of a saved schedule.
 *
 * @param s - Saved schedule
 * @returns Text such as "METAR every 30 min · full time · 24-hour TAF"
 * @example
 * const _ = true;
 */
export function scheduleSummary(s: HealthSchedule): string {
  const hours = s.operating_hours_utc?.[0];
  const parts = [
    fill(SH_SCHEDULE.every, { n: s.metar_interval_minutes }),
    hours ? fill(SH_SCHEDULE.part, { s: hours[0], e: hours[1] }) : SH_SCHEDULE.full,
    s.taf_type_hours === null
      ? SH_SCHEDULE.noTaf
      : fill(SH_SCHEDULE.tafHours, { n: s.taf_type_hours }),
  ];
  return parts.join(' · ');
}

/**
 * Incident form values.
 * @example
 * const _ = true;
 */
export interface IncidentDraft {
  /** Station. */
  icao: string;
  /** Metric, or empty. */
  metric: HealthMetricId | '';
  /** Title. */
  title: string;
  /** What happened. */
  detail: string;
  /** Corrective action. */
  action: string;
}

/** Longest title. */
export const TITLE_MAX = 160;

/** Longest detail or corrective action. */
export const TEXT_MAX = 2000;

/**
 * Form values of a saved incident.
 *
 * @param i - Incident
 * @returns Draft
 * @example
 * const _ = true;
 */
export function draftFromIncident(i: HealthIncident): IncidentDraft {
  return {
    icao: i.icao,
    metric: i.metric_id,
    title: i.title,
    detail: i.detail,
    action: i.corrective_action,
  };
}

/**
 * Inline errors of an incident form.
 *
 * @param d - Draft
 * @returns Errors by field (icao, metric, title, detail, action)
 * @example
 * const _ = true;
 */
export function incidentErrors(d: IncidentDraft): FormErrors {
  const errors: FormErrors = {};
  const title = d.title.trim();
  if (!d.icao) {
    errors.icao = SH_INCIDENT.needStation;
  }
  if (!d.metric) {
    errors.metric = SH_INCIDENT.needMetric;
  }
  if (!title) {
    errors.title = SH_INCIDENT.needTitle;
  } else if (title.length > TITLE_MAX) {
    errors.title = SH_INCIDENT.tooLongTitle;
  }
  if (d.detail.length > TEXT_MAX) {
    errors.detail = SH_INCIDENT.tooLongText;
  }
  if (d.action.length > TEXT_MAX) {
    errors.action = SH_INCIDENT.tooLongText;
  }
  return errors;
}

/**
 * Whether a form has no errors.
 *
 * @param errors - Errors
 * @returns True when empty
 * @example
 * const _ = true;
 */
export function isClean(errors: FormErrors): boolean {
  return Object.keys(errors).length === 0;
}
