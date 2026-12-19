/**
 * Station health Beta page model: column views, filters, status choices and
 * sort order of the stations table. A port of the design script, driven by
 * the overview API rows.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import type { HealthMetricId, HealthStation } from './stationHealthOverviewApi';
import {
  SH_METRIC_NAMES,
  SH_METRIC_TIPS,
  SH_OTHER_COLS,
} from './stationHealthPageCopy';

/**
 * Column set of the table.
 * @example
 * const _ = true;
 */
export type HealthView = 'comp' | 'rep' | 'qual' | 'conv' | 'all';

/**
 * Status choice of the "Show stations" select.
 * @example
 * const _ = true;
 */
export type HealthStatus = 'all' | 'ok' | 'bad' | 'rep' | 'qual' | 'conv';

/**
 * Columns other than the metrics.
 * @example
 * const _ = true;
 */
export type HealthOtherCol = keyof typeof SH_OTHER_COLS;

/**
 * One table column.
 * @example
 * const _ = true;
 */
export type HealthColId = HealthMetricId | HealthOtherCol;

/**
 * How a column draws its cells.
 * @example
 * const _ = true;
 */
export type HealthColKind = 'std' | 'low' | 'pct' | 'num' | 'conv' | 'err' | 'text';

/**
 * Sort key: rank (not met first), the station id, or a column.
 * @example
 * const _ = true;
 */
export type HealthSortKey = 'rank' | 'icao' | HealthColId;

/**
 * Filter panel and search values.
 * @example
 * const _ = true;
 */
export interface HealthFilters {
  /** ICAO region, or empty. */
  icao: string;
  /** WMO region, or empty. */
  wmo: string;
  /** Country, or empty. */
  country: string;
  /** "cmo" or empty. */
  group: string;
  /** Search text. */
  q: string;
}

/** Filters with nothing set. */
export const EMPTY_FILTERS: HealthFilters = {
  icao: '',
  wmo: '',
  country: '',
  group: '',
  q: '',
};

/** Reporting metrics. */
export const REPORTING_METRICS: readonly HealthMetricId[] = [
  'metar_availability',
  'metar_timeliness',
  'taf_availability',
  'taf_timeliness',
];

/** Data quality metrics. */
export const QUALITY_METRICS: readonly HealthMetricId[] = [
  'tac_syntax_validity',
  'iwxxm_xsd_pass',
  'iwxxm_schematron_pass',
];

/** All nine metrics, in table order. */
export const ALL_METRICS: readonly HealthMetricId[] = [
  ...REPORTING_METRICS,
  ...QUALITY_METRICS,
  'metar_rule_conformance',
  'taf_rule_conformance',
];

/** Columns and minimum table width (design px) of each view. */
export const HEALTH_VIEWS: Record<
  HealthView,
  { cols: readonly HealthColId[]; minW: number }
> = {
  comp: { cols: ['wmo', 'lowest', 'errors'], minW: 640 },
  rep: { cols: REPORTING_METRICS, minW: 720 },
  qual: { cols: QUALITY_METRICS, minW: 720 },
  conv: {
    cols: ['received', 'converted', 'errors', 'warnings', 'top_issue'],
    minW: 860,
  },
  all: {
    cols: [...REPORTING_METRICS, ...QUALITY_METRICS, 'errors', 'warnings'],
    minW: 1080,
  },
};

/** View order of the Columns group. */
export const VIEW_ORDER: readonly HealthView[] = ['comp', 'rep', 'qual', 'conv', 'all'];

/** Status order of the Show stations select. */
export const STATUS_ORDER: readonly HealthStatus[] = [
  'all',
  'ok',
  'bad',
  'rep',
  'qual',
  'conv',
];

/** Rows of the compare table. */
export const COMPARE_COLS: readonly HealthColId[] = [
  'wmo',
  ...REPORTING_METRICS,
  ...QUALITY_METRICS,
  'received',
  'errors',
  'warnings',
  'top_issue',
];

const KIND: Record<HealthOtherCol, HealthColKind> = {
  wmo: 'std',
  lowest: 'low',
  received: 'num',
  converted: 'conv',
  errors: 'err',
  warnings: 'num',
  top_issue: 'text',
};

/**
 * Whether a column is one of the nine metrics.
 *
 * @param col - Column
 * @returns True for a metric
 * @example
 * const _ = true;
 */
export function isMetric(col: HealthColId | 'icao'): col is HealthMetricId {
  return col in SH_METRIC_NAMES;
}

/**
 * Cell kind of a column.
 *
 * @param col - Column
 * @returns Kind
 * @example
 * const _ = true;
 */
export function colKind(col: HealthColId): HealthColKind {
  return isMetric(col) ? 'pct' : KIND[col];
}

/**
 * Header label of a column.
 *
 * @param col - Column
 * @returns Label
 * @example
 * const _ = true;
 */
export function colLabel(col: HealthColId): string {
  return isMetric(col) ? `${SH_METRIC_NAMES[col]} (%)` : SH_OTHER_COLS[col].label;
}

/**
 * Header tooltip of a column.
 *
 * @param col - Column
 * @returns Tooltip
 * @example
 * const _ = true;
 */
export function colTip(col: HealthColId): string {
  return isMetric(col) ? SH_METRIC_TIPS[col] : SH_OTHER_COLS[col].tip;
}

/**
 * Whether a column is right-aligned (numbers).
 *
 * @param col - Column
 * @returns True for number columns
 * @example
 * const _ = true;
 */
export function colNumeric(col: HealthColId): boolean {
  return !['std', 'low', 'text'].includes(colKind(col));
}

/**
 * Count the filter panel values that are set (not the search).
 *
 * @param filters - Filters
 * @returns Number set
 * @example
 * const _ = true;
 */
export function filterCount(filters: HealthFilters): number {
  return [filters.icao, filters.wmo, filters.country, filters.group].filter(Boolean)
    .length;
}

/**
 * Whether a station passes the filters and the search.
 *
 * @param s - Station
 * @param f - Filters
 * @returns True when in scope
 * @example
 * const _ = true;
 */
export function inScope(s: HealthStation, f: HealthFilters): boolean {
  const q = f.q.trim().toLowerCase();
  const text = `${s.icao} ${s.name} ${s.country}`.toLowerCase();
  return (
    (!f.icao || s.icao_region === f.icao) &&
    (!f.wmo || s.wmo_region === f.wmo) &&
    (!f.country || s.country === f.country) &&
    (!f.group || s.cmo_member) &&
    (!q || text.includes(q))
  );
}

const STATUS_TEST: Record<HealthStatus, (s: HealthStation) => boolean> = {
  all: () => true,
  ok: (s) => s.wmo_met,
  bad: (s) => !s.wmo_met,
  rep: (s) => !s.reporting_met,
  qual: (s) => !s.quality_met,
  conv: (s) => s.errors > 0,
};

/**
 * Whether a station passes the status choice.
 *
 * @param s - Station
 * @param status - Status choice
 * @returns True when shown
 * @example
 * const _ = true;
 */
export function matchesStatus(s: HealthStation, status: HealthStatus): boolean {
  return STATUS_TEST[status](s);
}

/**
 * Value a column sorts by.
 *
 * @param s - Station
 * @param key - Column or station id
 * @returns Number, text, or null when blank
 * @example
 * const _ = true;
 */
export function sortValue(
  s: HealthStation,
  key: HealthColId | 'icao',
): number | string | null {
  if (isMetric(key)) {
    return s.metrics[key];
  }
  const values: Record<HealthOtherCol | 'icao', number | string | null> = {
    icao: s.icao,
    wmo: s.wmo_met ? 1 : 0,
    lowest: s.lowest ? s.lowest.pct : null,
    received: s.received,
    converted: s.converted_pct,
    errors: s.errors,
    warnings: s.warnings,
    top_issue: s.top_issue ?? '',
  };
  return values[key];
}

/**
 * Order by station id.
 *
 * @param a - First station
 * @param b - Second station
 * @returns -1 or 1
 * @example
 * const _ = true;
 */
function byId(a: HealthStation, b: HealthStation): number {
  return a.icao < b.icao ? -1 : 1;
}

/**
 * Rank order: not met first, then the lowest metric, then the id.
 *
 * @param a - First station
 * @param b - Second station
 * @returns Sort number
 * @example
 * const _ = true;
 */
export function rankOrder(a: HealthStation, b: HealthStation): number {
  if (a.wmo_met !== b.wmo_met) {
    return a.wmo_met ? 1 : -1;
  }
  const x = a.lowest?.pct ?? Number.POSITIVE_INFINITY;
  const y = b.lowest?.pct ?? Number.POSITIVE_INFINITY;
  return x !== y ? x - y : byId(a, b);
}

/**
 * Column order; blank values go last in both directions.
 *
 * @param a - First station
 * @param b - Second station
 * @param key - Column
 * @param dir - 1 ascending, -1 descending
 * @returns Sort number
 * @example
 * const _ = true;
 */
export function columnOrder(
  a: HealthStation,
  b: HealthStation,
  key: HealthColId | 'icao',
  dir: 1 | -1,
): number {
  const x = sortValue(a, key);
  const y = sortValue(b, key);
  if (x === y) {
    return byId(a, b);
  }
  if (x === null || x === '') {
    return 1;
  }
  if (y === null || y === '') {
    return -1;
  }
  return (x < y ? -1 : 1) * dir;
}

/**
 * Stations the table shows, in order.
 *
 * @param scope - Stations in scope
 * @param status - Status choice
 * @param sort - Sort key
 * @param dir - 1 ascending, -1 descending
 * @returns Shown stations
 * @example
 * const _ = true;
 */
export function shownStations(
  scope: readonly HealthStation[],
  status: HealthStatus,
  sort: HealthSortKey,
  dir: 1 | -1,
): HealthStation[] {
  const rows = scope.filter((s) => matchesStatus(s, status));
  return rows.sort((a, b) =>
    sort === 'rank' ? rankOrder(a, b) : columnOrder(a, b, sort, dir),
  );
}

/**
 * Next sort after a header click: same key flips, a new key goes ascending.
 *
 * @param current - Current key and direction
 * @param key - Clicked key
 * @returns Next key and direction
 * @example
 * const _ = true;
 */
export function nextSort(
  current: { sort: HealthSortKey; dir: 1 | -1 },
  key: HealthSortKey,
): { sort: HealthSortKey; dir: 1 | -1 } {
  return current.sort === key
    ? { sort: key, dir: current.dir === 1 ? -1 : 1 }
    : { sort: key, dir: 1 };
}

/**
 * aria-sort value of a header.
 *
 * @param current - Current key and direction
 * @param key - Header key
 * @returns ascending, descending or none
 * @example
 * const _ = true;
 */
export function ariaSort(
  current: { sort: HealthSortKey; dir: 1 | -1 },
  key: HealthSortKey,
): 'ascending' | 'descending' | 'none' {
  if (current.sort !== key) {
    return 'none';
  }
  return current.dir === 1 ? 'ascending' : 'descending';
}

/**
 * Arrow after a header label.
 *
 * @param current - Current key and direction
 * @param key - Header key
 * @returns ` ▲`, ` ▼` or an empty string
 * @example
 * const _ = true;
 */
export function sortArrow(
  current: { sort: HealthSortKey; dir: 1 | -1 },
  key: HealthSortKey,
): string {
  const aria = ariaSort(current, key);
  return aria === 'none' ? '' : aria === 'ascending' ? ' ▲' : ' ▼';
}

/**
 * Tick or untick a station; a fifth tick is ignored.
 *
 * @param sel - Selected ids
 * @param id - Station id
 * @returns New selection
 * @example
 * const _ = true;
 */
export function toggleSelection(sel: readonly string[], id: string): string[] {
  if (sel.includes(id)) {
    return sel.filter((x) => x !== id);
  }
  return sel.length < 4 ? [...sel, id] : [...sel];
}

/**
 * Selection after "show all metrics" on a station.
 *
 * @param sel - Selected ids
 * @param id - Station id
 * @returns New selection
 * @example
 * const _ = true;
 */
export function viewSelection(sel: readonly string[], id: string): string[] {
  if (sel.includes(id)) {
    return [...sel];
  }
  return sel.length < 4 ? [...sel, id] : [id];
}
