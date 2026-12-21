/**
 * Operator copy of the Station health Beta page: head, filters, verdict,
 * tiles, stations table, compare, needs action and definitions. Drawer copy
 * is in `stationHealthPageCopyForms.ts`; both are in
 * {@link STATION_HEALTH_PAGE_COPY}.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: doc-standards]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

import type { HealthMetricId } from './stationHealthOverviewApi';
import { copyEntries, STATION_HEALTH_FORMS_COPY } from './stationHealthPageCopyForms';

/** METAR timeliness window, as the monitoring profile measures it. */
export const SH_METAR_WINDOW = 'from 15 min before to 6 min after observation time';

/** TAF timeliness window, as the monitoring profile measures it. */
export const SH_TAF_WINDOW = '30 to 60 min before validity start';

/** Owner to-do after a timeliness window that differs from the design. */
export const SH_WINDOW_CONFIRM = '[confirm against the CAR / CMO rule]';

/** Page copy, keyed by role. */
export const SH = {
  title: 'Station health',
  noticeSummary: 'Still being tested. Some metrics cannot be measured yet.',
  worksNow: [
    'METAR and TAF timeliness for each station',
    'TAC syntax valid and IWXXM XSD pass',
    'Audit report and CSV export [confirm]',
  ],
  notYet: [
    'Availability: needs the expected report schedule for each station',
    'IWXXM Schematron pass: not run in monitoring',
  ],
  targetItem: 'target',
  defaultTargetNote: 'Confirm CAR / CMO target',
  defaultCmoLabel: 'CMO criteria',
  defaultCmoNote: 'To confirm',
  period: 'Period',
  periods: {
    '6h': 'Last 6 hours',
    '1d': 'Last 24 hours',
    '30d': 'Last 30 days',
    '90d': 'Last 3 months',
    custom: 'Custom…',
  },
  dateRange: 'Date range',
  fromDate: 'From date',
  toWord: 'to',
  toDate: 'To date',
  rangeChoose: 'Choose the dates · UTC',
  rangeOrder: 'The start date must be on or before the end date.',
  chosenDates: 'Chosen dates',
  filters: 'Filters',
  audit: 'Audit report',
  icaoRegion: 'ICAO region',
  wmoRegion: 'WMO region',
  country: 'Country',
  group: 'Group',
  product: 'Product',
  all: 'All',
  allStations: 'All stations',
  cmoMembers: 'CMO members',
  cmoToConfirm: 'CMO member list [to confirm]',
  products: { both: 'METAR and TAF', metar: 'METAR', taf: 'TAF' },
  clearFilters: 'Clear filters',
  noMatchHead: 'No stations match these filters',
  noMatchSub: 'Clear a filter to see results.',
  allMetHead: 'All {n} stations met WMO standards',
  someMetHead: '{met} of {n} stations met WMO standards',
  notMet: 'Not met: ',
  andMore: ' and {n} more',
  showThe: 'Show the {n}',
  tileRep: 'Reporting: availability and timeliness',
  tileQual: 'Data quality: TAC syntax and IWXXM',
  tileConv: 'Converter',
  tileMet: '{met} of {n} met',
  allMet: 'All met',
  tileErrors: '{e} errors at {s} stations',
  tileMost: 'Most: {id} ({n})',
  noErrors: 'No errors',
  stations: 'Stations',
  search: 'Search stations',
  searchPlaceholder: 'ICAO or name, e.g. TTPP',
  showStations: 'Show stations',
  statuses: {
    all: 'All stations',
    ok: 'Met WMO standards',
    bad: 'Did not meet WMO standards',
    rep: 'Reporting not met',
    qual: 'Data quality not met',
    conv: 'Had converter errors',
  },
  columns: 'Columns',
  views: {
    comp: 'Compliance',
    rep: 'Reporting',
    qual: 'Quality',
    conv: 'Converter',
    all: 'All',
  },
  clear: 'Clear',
  selNone: 'Pick a station, or tick up to 4 to compare',
  selCount: '{n} selected',
  selMost: ' (most allowed)',
  compare: 'Compare',
  viewOne: 'View {id}',
  compareN: 'Compare {n}',
  cmpOne: '{id} · {name}: all metrics',
  cmpMany: 'Comparing {n} stations',
  liveFeed: 'Live feed',
  clearSelection: 'Clear selection',
  close: 'Close',
  metric: 'Metric',
  cmpFoot:
    'marks a value below the {t}% target. Tick more stations to compare, up to 4.',
  station: 'Station',
  name: 'Name',
  selectToCompare: 'Select {id} to compare',
  showAll: '{id} {name}: show all metrics',
  met: 'Met',
  notMetCell: 'Not met',
  noRows: 'No stations match.',
  showing: 'Showing {x} of {y} stations',
  notMetFirst: ', not met first',
  targetFoot: 'Target {t}%',
  blankCell: 'a blank cell means the metric does not apply',
  exportCsv: 'Export CSV',
  needsAction: 'Needs action',
  // Rule: the Needs action badge = open incidents + setup tasks, the two
  // numbers this line names. Below-target rows are listed, not counted.
  actLine: '{i} open {incidents}. {s} setup {tasks}.',
  incident: 'incident',
  incidents: 'incidents',
  task: 'task',
  tasks: 'tasks',
  nothing: 'Nothing needs action.',
  belowTarget: 'Below target',
  showMore: 'Show {n} more',
  showFewer: 'Show fewer',
  setup: 'Setup',
  targetSentence: 'Target {t}%.',
  viewTafs: 'View TAFs',
  viewMetars: 'View METARs',
  openIncident: 'Open incident',
  noSchedule: '{n} stations · no expected METAR or TAF schedule',
  noScheduleSub: 'Availability needs the expected report count for each station.',
  setSchedules: 'Set schedules',
  noSchematron: '{n} stations · IWXXM Schematron not run',
  noSchematronSub: 'Only XSD validation runs in monitoring.',
  turnOnSchematron: 'Turn on Schematron',
  schematronNote:
    'Schematron in monitoring is set by the service operator, not on this page. [confirm how]',
  incidentLog: 'Incident log',
  howKicker: 'How each metric is measured',
  howLine: 'Definitions, the {t}% target and sources.',
  sources:
    'Sources: ICAO Asia/Pacific ROBEX OPMET performance indices · WMO WIGOS Data Quality Monitoring System (WDQMS) · ICAO Annex 3 / PANS-MET',
  targetDt: 'Target',
  targetDd:
    '{t}% for availability and timeliness, as in ICAO regional OPMET monitoring.',
  ruleCatalogs: 'Rule catalogs',
} as const;

/** Rows of the "How each metric is measured" list, before the target row. */
export const SH_HOW_BEFORE = [
  {
    dt: 'Availability (%)',
    dd: 'Reports received ÷ reports expected in the period. Needs an expected schedule for each station.',
  },
  {
    dt: 'METAR timeliness (%)',
    dd: `Received ${SH_METAR_WINDOW}. Excludes SPECI, NIL and AMD; includes COR. ${SH_WINDOW_CONFIRM}`,
  },
  {
    dt: 'TAF timeliness (%)',
    dd: `Received ${SH_TAF_WINDOW}. Excludes NIL and AMD; includes COR. ${SH_WINDOW_CONFIRM}`,
  },
] as const;

/** TAC syntax row: text before and after the Rule catalogs link. */
export const SH_HOW_SYNTAX = {
  dt: 'TAC syntax valid (%)',
  before: 'Reports that pass the TAC checks (see ',
  after: ').',
} as const;

/** Rows after the TAC syntax row, before the target row. */
export const SH_HOW_MIDDLE = [
  {
    dt: 'IWXXM XSD and Schematron pass (%)',
    dd: 'Converted reports that pass the IWXXM schema, then the Schematron rules.',
  },
  { dt: 'Annex 3 conformance (%)', dd: 'Reports with no Annex 3 rule errors.' },
] as const;

/** Rows after the target row. */
export const SH_HOW_AFTER = [
  {
    dt: 'Meets WMO standards',
    dd: 'Availability, timeliness, TAC syntax valid, IWXXM XSD pass and IWXXM Schematron pass are all at or above the target. ICAO Annex 3 conformance is not part of this yet. [Confirm against the WMO dashboard]',
  },
  {
    dt: 'Converter',
    dd: 'What happened when this station’s reports went through TAC to IWXXM: reports received, share converted, errors (not converted) and warnings.',
  },
] as const;

/** Metric names. */
export const SH_METRIC_NAMES: Record<HealthMetricId, string> = {
  metar_availability: 'METAR availability',
  metar_timeliness: 'METAR timeliness',
  taf_availability: 'TAF availability',
  taf_timeliness: 'TAF timeliness',
  tac_syntax_validity: 'TAC syntax valid',
  iwxxm_xsd_pass: 'IWXXM XSD pass',
  iwxxm_schematron_pass: 'IWXXM Schematron pass',
  metar_rule_conformance: 'METAR Annex 3 conformance',
  taf_rule_conformance: 'TAF Annex 3 conformance',
};

/** Metric tooltips; also the reason line of a below-target row. */
export const SH_METRIC_TIPS: Record<HealthMetricId, string> = {
  metar_availability: 'Reports received ÷ reports expected in the period.',
  taf_availability: 'Reports received ÷ reports expected in the period.',
  metar_timeliness: `Share of METARs received ${SH_METAR_WINDOW}. ${SH_WINDOW_CONFIRM}`,
  taf_timeliness: `Share of TAFs received ${SH_TAF_WINDOW}. ${SH_WINDOW_CONFIRM}`,
  tac_syntax_validity: 'Share of reports that pass the TAC checks in Rule catalogs.',
  iwxxm_xsd_pass: 'Share of converted reports that pass the IWXXM schema.',
  iwxxm_schematron_pass:
    'Share of converted reports that pass the Schematron rules, which run after the schema.',
  metar_rule_conformance: 'Share of METARs with no ICAO Annex 3 rule errors.',
  taf_rule_conformance: 'Share of TAFs with no ICAO Annex 3 rule errors.',
};

/** Labels and tips of the non-metric columns. */
export const SH_OTHER_COLS = {
  wmo: {
    label: 'WMO standards',
    tip: 'Met when availability, timeliness, TAC syntax, IWXXM XSD and IWXXM Schematron are all at or above the target.',
  },
  lowest: {
    label: 'Lowest metric',
    tip: 'The weakest of the nine metrics for this station.',
  },
  received: {
    label: 'Reports received',
    tip: 'Reports from this station that went through TAC to IWXXM in the period.',
  },
  converted: {
    label: 'Converted (%)',
    tip: 'Share of received reports that produced an IWXXM file.',
  },
  errors: { label: 'Converter errors', tip: 'Reports that could not be converted.' },
  warnings: {
    label: 'Warnings',
    tip: 'Reports converted with at least one warning note.',
  },
  top_issue: {
    label: 'Most common issue',
    tip: 'The note raised most often for this station.',
  },
} as const;

/** ICAO region choices of the filter. */
export const SH_ICAO_REGIONS = [
  'AFI',
  'APAC',
  'CAR',
  'EUR/NAT',
  'MID',
  'NAM',
  'SAM',
] as const;

/** WMO region choices of the filter: value and label. */
export const SH_WMO_REGIONS = [
  { value: 'I', label: 'I Africa' },
  { value: 'II', label: 'II Asia' },
  { value: 'III', label: 'III South America' },
  { value: 'IV', label: 'IV North and Central America, Caribbean' },
  { value: 'V', label: 'V South-West Pacific' },
  { value: 'VI', label: 'VI Europe' },
] as const;

/**
 * Fill `{name}` slots of a copy template.
 *
 * @param template - Copy with slots
 * @param values - Slot values
 * @returns Filled text
 * @example
 * const _ = true;
 */
export function fill(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (slot, key: string) =>
    key in values ? String(values[key]) : slot,
  );
}

/**
 * Put an owner to-do note in brackets, with the first letter in the case asked.
 *
 * @param note - Note such as "Confirm CAR / CMO target"
 * @param upper - Upper-case first letter
 * @returns ` [confirm …]`, or an empty string
 * @example
 * const _ = true;
 */
export function confirmNote(note: string, upper: boolean): string {
  const text = note.trim();
  if (!text) {
    return '';
  }
  const first = upper ? text.charAt(0).toUpperCase() : text.charAt(0).toLowerCase();
  return ` [${first}${text.slice(1)}]`;
}

/**
 * Catalog entries of the Station health Beta page.
 * @example
 * const _ = true;
 */
export const STATION_HEALTH_PAGE_COPY: OperatorVisibleCopyEntry[] = [
  ...copyEntries('health.window', {
    SH_METAR_WINDOW,
    SH_TAF_WINDOW,
    SH_WINDOW_CONFIRM,
  }),
  ...copyEntries('health', SH),
  ...copyEntries('health.how-before', SH_HOW_BEFORE),
  ...copyEntries('health.how-syntax', SH_HOW_SYNTAX),
  ...copyEntries('health.how-middle', SH_HOW_MIDDLE),
  ...copyEntries('health.how-after', SH_HOW_AFTER),
  ...copyEntries('health.metric', SH_METRIC_NAMES),
  ...copyEntries('health.tip', SH_METRIC_TIPS),
  ...copyEntries('health.col', SH_OTHER_COLS),
  ...copyEntries('health.icao-region', SH_ICAO_REGIONS),
  ...copyEntries('health.wmo-region', SH_WMO_REGIONS),
  ...STATION_HEALTH_FORMS_COPY,
];
