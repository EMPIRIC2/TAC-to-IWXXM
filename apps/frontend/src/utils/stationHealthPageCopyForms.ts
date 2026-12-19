/**
 * Operator copy of the Station health drawers: audit report, expected
 * schedules, incidents and the incident log, plus API error words.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097] [Corpus: doc-standards]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Audit report drawer. */
export const SH_AUDIT = {
  title: 'Audit report',
  period: 'Period',
  periods: { '30d': 'Last 30 days', '90d': 'Last 90 days' },
  keeps: 'The service keeps 90 days of reports.',
  measureAgainst: 'Measure against',
  icaoOpmet: 'ICAO OPMET monitoring (availability, timeliness, {t}%)',
  wdqms: 'WMO WDQMS availability categories',
  include: 'Include',
  includes: {
    metrics: 'Metrics by station',
    below_target: 'Below-target list with failing reports',
    incidents: 'Incidents and corrective actions',
    definitions: 'Metric definitions and data sources',
  },
  format: 'Format',
  pdf: 'PDF',
  csv: 'CSV',
  generate: 'Generate report',
  generating: 'Generating…',
  qms: 'Supports QMS evidence for Annex 3 quality management.',
  needMeasure: 'Choose at least one measure.',
  needInclude: 'Choose at least one part to include.',
  done: 'Report downloaded: {name}',
} as const;

/** Sign-in panel inside a drawer. */
export const SH_LOCK = {
  schedules: 'Sign in to set schedules',
  schedulesSub: 'Schedules are saved under your account, so setting one needs sign-in.',
  incident: 'Sign in to open an incident',
  incidentSub: 'Incidents are saved under your name, so opening one needs sign-in.',
  signIn: 'Sign in',
} as const;

/** Expected schedules drawer. */
export const SH_SCHEDULE = {
  title: 'Expected schedules',
  intro: 'Availability needs the expected report count for each station.',
  station: 'Station',
  chooseStation: 'Choose a station',
  noScheduleGroup: 'No schedule yet',
  scheduledGroup: 'Schedule set',
  metarEvery: 'METAR every',
  min30: '30 min',
  min60: '60 min',
  operating: 'Operating hours',
  fullTime: 'Full time (24 hours)',
  partTime: 'Part time',
  fromHour: 'From (hour UTC)',
  toHour: 'To (hour UTC)',
  hoursHint: 'Whole hours, 0 to 24. For example 10 to 22.',
  tafType: 'TAF type',
  noTaf: 'No TAF',
  taf9: '9-hour TAF',
  taf24: '24-hour TAF',
  taf30: '30-hour TAF',
  save: 'Save schedule',
  saving: 'Saving…',
  remove: 'Delete schedule',
  saved: 'Schedule saved for {id}.',
  deleted: 'Schedule deleted for {id}.',
  list: 'Saved schedules',
  empty: 'No schedules yet.',
  every: 'METAR every {n} min',
  full: 'full time',
  part: 'part time {s}–{e} UTC',
  tafHours: '{n}-hour TAF',
  byMe: 'Set by you',
  byOther: 'Set by another operator',
  edit: 'Edit',
  editLabel: 'Edit the schedule for {id}',
  needStation: 'Choose a station.',
  badFrom: 'Enter a whole hour from 0 to 23.',
  badTo: 'Enter a whole hour from 1 to 24.',
  badOrder: 'The end hour must be after the start hour.',
  confirmTitle: 'Delete this schedule?',
  confirmText: 'Availability for {id} cannot be measured without a schedule.',
  confirmDelete: 'Delete',
  cancel: 'Cancel',
} as const;

/** Incident drawer. */
export const SH_INCIDENT = {
  openTitle: 'Open an incident',
  editTitle: 'Edit incident',
  station: 'Station',
  metric: 'Metric',
  chooseStation: 'Choose a station',
  chooseMetric: 'Choose a metric',
  title: 'Title',
  titleHint: 'For example: TAF late after link outage.',
  detail: 'What happened',
  action: 'Corrective action',
  open: 'Open incident',
  opening: 'Opening…',
  save: 'Save changes',
  closeIt: 'Close incident',
  reopen: 'Reopen incident',
  opened: 'Incident opened for {id}.',
  closed: 'Incident closed.',
  reopened: 'Incident reopened.',
  changed: 'Changes saved.',
  needStation: 'Choose a station.',
  needMetric: 'Choose a metric.',
  needTitle: 'Enter a title.',
  tooLongTitle: 'Use 160 characters or fewer.',
  tooLongText: 'Use 2000 characters or fewer.',
  status: 'Status',
  statusOpen: 'Open',
  statusClosed: 'Closed',
} as const;

/** Incident log drawer. */
export const SH_LOG = {
  title: 'Incident log',
  show: 'Show incidents',
  open: 'Open',
  closed: 'Closed',
  all: 'All',
  empty: 'No incidents.',
  openedAt: 'Opened {at}',
  closedAt: 'Closed {at}',
  edit: 'Edit',
  editLabel: 'Edit incident: {title}',
  guest: 'Sign in to open or edit incidents.',
  signIn: 'Sign in',
  byOther: 'Opened by another operator',
} as const;

/** API errors in words. */
export const SH_API_ERRORS = {
  e0: 'The service did not answer. Try again.',
  e400: 'The request was not accepted: {detail}',
  e401: 'Your session has ended. Sign in again.',
  e401Guest: 'Sign in to see this.',
  e403: 'Your account cannot make this change.',
  e404: 'Not found. It may have been deleted, or another operator owns it.',
  e409: '{detail}',
  e409Fallback:
    'You reached the limit for incidents. Close one, or try again tomorrow.',
  e413: 'The text is too long to send. Make it shorter.',
  e422: 'Some values are not valid: {detail}',
  other: 'Could not save. {detail}',
} as const;

/**
 * Flatten a copy object into catalog entries.
 *
 * @param prefix - Id prefix
 * @param value - String, list or object of strings
 * @returns Catalog entries
 * @example
 * const _ = true;
 */
export function copyEntries(
  prefix: string,
  value: unknown,
): OperatorVisibleCopyEntry[] {
  if (typeof value === 'string') {
    return [{ id: prefix, text: value }];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, item]) =>
    copyEntries(`${prefix}.${key}`, item),
  );
}

/**
 * Catalog entries of the Station health drawers.
 * @example
 * const _ = true;
 */
export const STATION_HEALTH_FORMS_COPY: OperatorVisibleCopyEntry[] = [
  ...copyEntries('health.audit', SH_AUDIT),
  ...copyEntries('health.lock', SH_LOCK),
  ...copyEntries('health.schedule', SH_SCHEDULE),
  ...copyEntries('health.incident', SH_INCIDENT),
  ...copyEntries('health.log', SH_LOG),
  ...copyEntries('health.error', SH_API_ERRORS),
];
