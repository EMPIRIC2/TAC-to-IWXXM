/**
 * Filters, sorts, and copy for the "Stations in view" table.
 * [Corpus: product §F37] [Corpus: ui-style]
 */

import { gradeLabel, gradeRank } from '@/utils/liveMapHealthGrade';
import type { DecodedMetar } from '@/utils/liveMapMetarDecode';
import { LIVE_MAP_TABLE_ROW_CAP, rowCapNote } from '@/utils/liveMapInView';
import type { StationRow } from '@/utils/liveMapStationRows';

/** Table title. */
export const LIVE_MAP_TABLE_TITLE = 'Stations in view';
/** Find box placeholder. */
export const LIVE_MAP_TABLE_FIND = 'Find ICAO or name';
/** Health overlay checkbox label. */
export const LIVE_MAP_TABLE_HEALTH_OVERLAY = 'Health overlay';
/** Empty state. */
export const LIVE_MAP_TABLE_EMPTY = 'No stations in view.';
/** Empty state after filters. */
export const LIVE_MAP_TABLE_NO_MATCH = 'No station matches these filters.';
/** Shown while the map draws region chips instead of station chips. */
export const LIVE_MAP_TABLE_ZOOM_IN =
  'Zoom in to the station level to list stations, or type an ICAO or name in Find.';
/** Grade column header. */
export const LIVE_MAP_TABLE_GRADE = 'Grade ◐';

/**
 * Column headers in display order; Grade is inserted when the overlay is on.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_COLUMNS = [
  'ICAO',
  'Name',
  'METAR now · wx',
  'METAR now · cloud',
  'T / Td',
  'QNH',
  'Wind',
  'Vis',
  'Flags',
  'Age',
  'TREND (next 2 h)',
  'TAF in force now',
  'Agree',
  'Next TAF',
] as const;

/**
 * Sort choices.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_SORTS = [
  { id: 'newest', label: 'Newest observation', overlayOnly: false },
  { id: 'icao', label: 'ICAO A–Z', overlayOnly: false },
  { id: 'health', label: 'Worst health first', overlayOnly: true },
  { id: 'visibility', label: 'Lowest visibility', overlayOnly: false },
  { id: 'wind', label: 'Strongest wind', overlayOnly: false },
  { id: 'oldest', label: 'Oldest report', overlayOnly: false },
] as const;

/**
 * Product filter choices.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_PRODUCTS = [
  { id: 'any', label: 'Product: any' },
  { id: 'speci-1h', label: 'SPECI in last hour' },
  { id: 'has-taf', label: 'Has TAF' },
  { id: 'taf-amd', label: 'TAF amended' },
] as const;

/**
 * Weather filter choices.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_WEATHER = [
  { id: 'any', label: 'Weather: any' },
  { id: 'precip', label: 'Precipitation' },
  { id: 'ts', label: 'Thunderstorm' },
  { id: 'vis-5km', label: 'Vis below 5 km' },
  { id: 'wind-20kt', label: 'Wind over 20 kt' },
] as const;

/**
 * Age filter choices.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_AGES = [
  { id: 'any', label: 'Age: any' },
  { id: 'under-30', label: 'Under 30 min' },
  { id: 'over-60', label: 'Over 1 h' },
] as const;

/**
 * Sort id.
 * @example
 * const _ = true;
 */
export type StationTableSort = (typeof LIVE_MAP_TABLE_SORTS)[number]['id'];
/**
 * Product filter id.
 * @example
 * const _ = true;
 */
export type StationTableProduct = (typeof LIVE_MAP_TABLE_PRODUCTS)[number]['id'];
/**
 * Weather filter id.
 * @example
 * const _ = true;
 */
export type StationTableWeather = (typeof LIVE_MAP_TABLE_WEATHER)[number]['id'];
/**
 * Age filter id.
 * @example
 * const _ = true;
 */
export type StationTableAge = (typeof LIVE_MAP_TABLE_AGES)[number]['id'];

/**
 * Every filter the table header exposes.
 * @example
 * const _ = true;
 */
export type StationTableFilters = {
  find: string;
  product: StationTableProduct;
  weather: StationTableWeather;
  age: StationTableAge;
};

/**
 * Default filters.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_TABLE_DEFAULT_FILTERS: StationTableFilters = {
  find: '',
  product: 'any',
  weather: 'any',
  age: 'any',
};

/**
 * True when the row matches the Find text (ICAO prefix or name fragment).
 *
 * @param row - Table row
 * @param find - Operator text
 * @returns Whether to keep the row
 * @example
 * const _ = true;
 */
export function rowMatchesFind(row: StationRow, find: string): boolean {
  const needle = find.trim().toUpperCase();
  if (!needle) {
    return true;
  }
  return (
    row.icao.toUpperCase().startsWith(needle) || row.name.toUpperCase().includes(needle)
  );
}

/**
 * True when the row passes the Product filter.
 *
 * @param row - Table row
 * @param product - Filter id
 * @returns Whether to keep the row
 * @example
 * const _ = true;
 */
export function rowMatchesProduct(
  row: StationRow,
  product: StationTableProduct,
): boolean {
  switch (product) {
    case 'speci-1h':
      return row.speciInLastHour;
    case 'has-taf':
      return row.tafReport !== null;
    case 'taf-amd':
      return row.flags.includes('TAF AMD');
    default:
      return true;
  }
}

/**
 * True when the row passes the Weather filter.
 *
 * @param row - Table row
 * @param weather - Filter id
 * @returns Whether to keep the row
 * @example
 * const _ = true;
 */
export function rowMatchesWeather(
  row: StationRow,
  weather: StationTableWeather,
): boolean {
  if (weather === 'any') {
    return true;
  }
  const decoded = row.decoded;
  if (!decoded) {
    return false;
  }
  switch (weather) {
    case 'precip':
      return decoded.hasPrecipitation;
    case 'ts':
      return decoded.hasThunderstorm;
    case 'vis-5km':
      return decoded.visibilityM !== null && decoded.visibilityM < 5000;
    default:
      return strongestWindKt(decoded) > 20;
  }
}

/**
 * Strongest wind on a decoded report: gust when present, else the mean.
 *
 * @param decoded - Decoded METAR
 * @returns Knots; 0 when the wind group is missing
 * @example
 * const _ = true;
 */
export function strongestWindKt(decoded: DecodedMetar): number {
  return Math.max(decoded.windSpeedKt ?? 0, decoded.windGustKt ?? 0);
}

/**
 * True when the row passes the Age filter.
 *
 * @param row - Table row
 * @param age - Filter id
 * @returns Whether to keep the row
 * @example
 * const _ = true;
 */
export function rowMatchesAge(row: StationRow, age: StationTableAge): boolean {
  const minutes = row.age.minutes;
  switch (age) {
    case 'under-30':
      return minutes !== null && minutes < 30;
    case 'over-60':
      return minutes !== null && minutes > 60;
    default:
      return true;
  }
}

/**
 * Apply every header filter.
 *
 * @param rows - All rows
 * @param filters - Header filters
 * @returns Rows that pass
 * @example
 * const _ = true;
 */
export function filterStationRows(
  rows: readonly StationRow[],
  filters: StationTableFilters,
): StationRow[] {
  return rows.filter(
    (row) =>
      rowMatchesFind(row, filters.find) &&
      rowMatchesProduct(row, filters.product) &&
      rowMatchesWeather(row, filters.weather) &&
      rowMatchesAge(row, filters.age),
  );
}

/**
 * Numeric sort key; nulls go last.
 *
 * @param value - Number or null
 * @param direction - `asc` or `desc`
 * @returns Comparable number
 */
function keyOf(value: number | null, direction: 'asc' | 'desc'): number {
  if (value === null) {
    return Number.POSITIVE_INFINITY;
  }
  return direction === 'asc' ? value : -value;
}

/**
 * Sort key for one row under a sort choice.
 *
 * @param row - Table row
 * @param sort - Sort id
 * @returns Comparable number (ties fall back to ICAO)
 * @example
 * const _ = true;
 */
export function stationRowSortKey(row: StationRow, sort: StationTableSort): number {
  switch (sort) {
    case 'newest':
      return keyOf(row.observedMs, 'desc');
    case 'oldest':
      return keyOf(row.observedMs, 'asc');
    case 'health':
      return gradeRank(row.grade);
    case 'visibility':
      return keyOf(row.decoded?.visibilityM ?? null, 'asc');
    case 'wind':
      return keyOf(row.decoded ? strongestWindKt(row.decoded) : null, 'desc');
    default:
      return 0;
  }
}

/**
 * Sort rows by the chosen key, then ICAO A–Z.
 *
 * @param rows - Filtered rows
 * @param sort - Sort id
 * @returns New sorted array
 * @example
 * const _ = true;
 */
export function sortStationRows(
  rows: readonly StationRow[],
  sort: StationTableSort,
): StationRow[] {
  return [...rows].sort((left, right) => {
    const leftKey = stationRowSortKey(left, sort);
    const rightKey = stationRowSortKey(right, sort);
    if (leftKey === rightKey) {
      return left.icao.localeCompare(right.icao);
    }
    if (leftKey === Number.POSITIVE_INFINITY) {
      return 1;
    }
    return rightKey === Number.POSITIVE_INFINITY ? -1 : leftKey - rightKey;
  });
}

/**
 * Header count text: `N of M`.
 *
 * @param shown - Rows after filters
 * @param total - Rows in view
 * @returns Display text
 * @example
 * const _ = true;
 */
export function stationCountText(shown: number, total: number): string {
  return `${shown} of ${total}`;
}

/**
 * Sort choices offered for the current overlay state.
 *
 * @param overlayOn - Whether the health overlay is on
 * @returns Sort options
 * @example
 * const _ = true;
 */
export function availableSorts(
  overlayOn: boolean,
): Array<{ id: StationTableSort; label: string }> {
  return LIVE_MAP_TABLE_SORTS.filter((sort) => overlayOn || !sort.overlayOnly).map(
    (sort) => ({
      id: sort.id,
      label: sort.label,
    }),
  );
}

/** Grade column sits after QNH (index 6) when the overlay is on. */
export const GRADE_COLUMN_INDEX = 6;
const COLUMN_WIDTHS = [
  '4.5rem',
  '11rem',
  '12rem',
  '14rem',
  '6rem',
  '6rem',
  '10rem',
  '5rem',
  '9rem',
  '5rem',
  '12rem',
  '16rem',
  '5rem',
  '10rem',
];
const GRADE_WIDTH = '5.5rem';

/**
 * Column labels for the current overlay state.
 *
 * @param overlayOn - Whether the Grade column shows
 * @returns Header labels in order
 * @example
 * const _ = true;
 */
export function tableColumns(overlayOn: boolean): string[] {
  const columns: string[] = [...LIVE_MAP_TABLE_COLUMNS];
  if (overlayOn) {
    columns.splice(GRADE_COLUMN_INDEX, 0, LIVE_MAP_TABLE_GRADE);
  }
  return columns;
}

/**
 * Shared CSS grid template for the header and every row.
 *
 * @param overlayOn - Whether the Grade column shows
 * @returns `grid-template-columns` value
 * @example
 * const _ = true;
 */
export function tableGridTemplate(overlayOn: boolean): string {
  const widths = [...COLUMN_WIDTHS];
  if (overlayOn) {
    widths.splice(GRADE_COLUMN_INDEX, 0, GRADE_WIDTH);
  }
  return widths.map((width) => `minmax(${width}, auto)`).join(' ');
}

/**
 * Cell values for one row, in column order.
 *
 * @param row - Station row
 * @param overlayOn - Whether the Grade column shows
 * @returns Cells as text; Grade and Age carry their own render in the row
 * @example
 * const _ = true;
 */
export function rowCells(row: StationRow, overlayOn: boolean): string[] {
  const dash = '—';
  const decoded = row.decoded
    ? [
        row.decoded.weather,
        row.decoded.cloud,
        row.decoded.temperature,
        row.decoded.qnh,
        row.decoded.wind,
        row.decoded.visibility,
      ]
    : [dash, dash, dash, dash, dash, dash];
  const cells = [
    row.icao,
    row.name,
    ...decoded,
    row.flags.join(', ') || dash,
    row.age.text,
    row.trend,
    row.taf.text,
    row.agree,
    row.nextTaf,
  ];
  if (overlayOn) {
    cells.splice(GRADE_COLUMN_INDEX, 0, gradeLabel(row.grade));
  }
  return cells;
}

/**
 * Rows the table draws plus the notes that explain what it left out.
 *
 * @param matched - Rows after filters and sort
 * @param clustered - True while the map shows region chips
 * @param find - Current Find term
 * @returns Drawn rows, cap note, and whether the map needs zoom first
 * @example
 * const _ = true;
 */
export function drawnTableRows(
  matched: StationRow[],
  clustered: boolean,
  find: string,
): { shown: StationRow[]; capNote: string; needsZoom: boolean } {
  const needsZoom = clustered && find.trim() === '';
  const shown = needsZoom ? [] : matched.slice(0, LIVE_MAP_TABLE_ROW_CAP);
  const capNote = needsZoom ? '' : rowCapNote(shown.length, matched.length);
  return { shown, capNote, needsZoom };
}
