/**
 * Filters of the Live map page: ICAO region, product, period, WMO region
 * and sub-region, layers, and the Show choice of the stations table. Each
 * one maps onto the existing live-map data: ICAO regions come from the
 * location indicator (`liveMapIcaoRegions`), WMO regions from the
 * coordinate boxes of `liveMapRegions`.
 * [Corpus: ui-style §Live map] [Corpus: product §F37] [Corpus: api §Live map]
 */

import type { LivePlace, MapTimePreset } from '@/models/liveMap';
import { icaoRegionName } from '@/utils/liveMapIcaoRegions';
import { AFI, APAC, CAR, EUR, MID, NAM, SAM } from '@/utils/liveMapIcaoPrefixTable';
import { LMP_ALL, LMP_ALL_PRODUCTS, LMP_PERIODS } from '@/utils/liveMapPageCopy';
import {
  metricStatus,
  type LmpMetric,
  type LmpStation,
} from '@/utils/liveMapPageMetrics';
import { placeRegion } from '@/utils/liveMapRegions';

/**
 * One select option.
 * @example
 * const _ = true;
 */
export interface LmpOption {
  /** Value. */
  value: string;
  /** Text. */
  label: string;
}

/**
 * ICAO region options in design order, with the map view each one opens.
 * @example
 * const _ = true;
 */
export const LMP_ICAO_REGIONS: readonly (LmpOption & {
  name: string;
  center: [number, number];
  zoom: number;
})[] = [
  { value: 'CAR', label: 'CAR', name: CAR, center: [17, -72], zoom: 5 },
  { value: 'all', label: LMP_ALL, name: '', center: [20, 0], zoom: 2 },
  { value: 'AFI', label: 'AFI', name: AFI, center: [5, 20], zoom: 3 },
  { value: 'APAC', label: 'APAC', name: APAC, center: [10, 120], zoom: 3 },
  { value: 'EUR', label: 'EUR/NAT', name: EUR, center: [52, 10], zoom: 4 },
  { value: 'MID', label: 'MID', name: MID, center: [27, 47], zoom: 4 },
  { value: 'NAM', label: 'NAM', name: NAM, center: [45, -100], zoom: 3 },
  { value: 'SAM', label: 'SAM', name: SAM, center: [-15, -60], zoom: 3 },
];

/**
 * Product options in design order. `swxa` has no place on the map.
 * @example
 * const _ = true;
 */
export const LMP_PRODUCTS: readonly LmpOption[] = [
  { value: 'all', label: LMP_ALL_PRODUCTS },
  ...['metar', 'speci', 'taf', 'sigmet', 'airmet', 'vaa', 'tca', 'swxa', 'vona'].map(
    (value) => ({ value, label: value.toUpperCase() }),
  ),
];

/**
 * Period options in design order.
 * @example
 * const _ = true;
 */
export const LMP_PERIOD_OPTIONS: readonly LmpOption[] = Object.entries(LMP_PERIODS).map(
  ([value, label]) => ({ value, label }),
);

/** WMO Regional Association of each coordinate sub-region of `liveMapRegions`. */
const WMO_BY_SUBREGION: Readonly<Record<string, string>> = {
  Caribbean: 'IV',
  'Central America': 'IV',
  'North America': 'IV',
  'South America': 'III',
  Europe: 'VI',
  'Middle East': 'II',
  'South Asia': 'II',
  'North Asia': 'II',
  Asia: 'II',
  'Southeast Asia': 'V',
  Oceania: 'V',
  Africa: 'I',
};

/**
 * WMO sub-regions in design order: IV first, then the others.
 * @example
 * const _ = true;
 */
export const LMP_WMO_SUBREGIONS: readonly string[] = [
  'Caribbean',
  'Central America',
  'North America',
  'South America',
  'Europe',
  'Middle East',
  'South Asia',
  'North Asia',
  'Asia',
  'Southeast Asia',
  'Oceania',
  'Africa',
];

/**
 * Sub-region options for a WMO region, with "All" second as drawn.
 *
 * @param wmo - WMO region code or `all`
 * @returns Options
 * @example
 * const _ = true;
 */
export function wmoSubregionOptions(wmo: string): LmpOption[] {
  const names = LMP_WMO_SUBREGIONS.filter(
    (name) => wmo === 'all' || WMO_BY_SUBREGION[name] === wmo,
  );
  const options = names.map((name) => ({
    value: name,
    label: `${WMO_BY_SUBREGION[name] as string} · ${name}`,
  }));
  const all = { value: 'all', label: LMP_ALL };
  return options.length > 0
    ? [options[0] as LmpOption, all, ...options.slice(1)]
    : [all];
}

/**
 * Layer ids in design order; all but `temps` are area products.
 * @example
 * const _ = true;
 */
export const LMP_LAYER_IDS = [
  'airmet',
  'sigmet',
  'vaa',
  'tca',
  'vona',
  'temps',
] as const;

/**
 * One layer id.
 * @example
 * const _ = true;
 */
export type LmpLayer = (typeof LMP_LAYER_IDS)[number];

/**
 * Filter state of the page.
 * @example
 * const _ = true;
 */
export interface LmpFilters {
  /** ICAO region option. */
  icao: string;
  /** Product option. */
  product: string;
  /** Period option. */
  period: MapTimePreset;
  /** WMO region code or `all`. */
  wmo: string;
  /** WMO sub-region name or `all`. */
  sub: string;
  /** Layers that are on. */
  layers: ReadonlySet<LmpLayer>;
}

/**
 * Filters as the design opens: CAR, all products, latest, IV · Caribbean.
 * @example
 * const _ = true;
 */
export const LMP_DEFAULT_FILTERS: LmpFilters = {
  icao: 'CAR',
  product: 'all',
  period: 'latest',
  wmo: 'IV',
  sub: 'Caribbean',
  layers: new Set<LmpLayer>(['airmet', 'sigmet', 'vaa', 'tca', 'vona']),
};

/**
 * Filters that show a given station: its ICAO region, every WMO region.
 *
 * @param code - ICAO code
 * @returns Filters
 * @example
 * const _ = true;
 */
export function filtersForStation(code: string): LmpFilters {
  const name = icaoRegionName(code);
  const region = LMP_ICAO_REGIONS.find((item) => item.name === name);
  return {
    ...LMP_DEFAULT_FILTERS,
    icao: region ? region.value : 'all',
    wmo: 'all',
    sub: 'all',
  };
}

const STATION_PRODUCTS = ['metar', 'speci', 'taf'];
const AREA_PRODUCTS = ['airmet', 'sigmet', 'vaa', 'tca', 'vona'];

/**
 * Products to ask the live-map API for.
 *
 * @param filters - Page filters
 * @returns Comma list; empty when nothing on the map can be shown
 * @example
 * const _ = true;
 */
export function productsQuery(filters: LmpFilters): string {
  if (filters.product !== 'all') {
    const known = [...STATION_PRODUCTS, ...AREA_PRODUCTS].includes(filters.product);
    return known ? filters.product : '';
  }
  const areas = AREA_PRODUCTS.filter((id) => filters.layers.has(id as LmpLayer));
  return [...STATION_PRODUCTS, ...areas].join(',');
}

/**
 * Whether a place passes the region filters.
 *
 * @param place - Place
 * @param filters - Page filters
 * @returns True to keep it
 * @example
 * const _ = true;
 */
export function passesRegions(place: LivePlace, filters: LmpFilters): boolean {
  const region = LMP_ICAO_REGIONS.find((item) => item.value === filters.icao);
  if (region?.name && icaoRegionName(place.place_key) !== region.name) {
    return false;
  }
  const sub = placeRegion(place.latitude, place.longitude).name;
  if (filters.wmo !== 'all' && WMO_BY_SUBREGION[sub] !== filters.wmo) {
    return false;
  }
  return filters.sub === 'all' || sub === filters.sub;
}

/** Hours each period choice covers. */
const PERIOD_HOURS: Record<MapTimePreset, number> = {
  latest: 1,
  '1h': 1,
  '3h': 3,
  '6h': 6,
  '12h': 12,
  full: 24,
};

/**
 * Whether the newest report is inside the chosen period. An unreadable time stays.
 *
 * @param place - Loaded place
 * @param period - Period choice
 * @param nowMs - Clock
 * @returns Whether the place stays
 */
function inPeriod(place: LivePlace, period: MapTimePreset, nowMs: number): boolean {
  const issued = Date.parse(place.reports[0]?.observed_at ?? '');
  return Number.isNaN(issued) || nowMs - issued <= PERIOD_HOURS[period] * 3_600_000;
}

/**
 * Places that pass the page filters. Area reports skip the ICAO region test.
 *
 * @param places - Loaded places
 * @param filters - Page filters
 * @param nowMs - Clock
 * @returns Kept places
 * @example
 * const _ = true;
 */
export function filterPagePlaces(
  places: readonly LivePlace[],
  filters: LmpFilters,
  nowMs: number,
): LivePlace[] {
  return places.filter(
    (place) =>
      inPeriod(place, filters.period, nowMs) &&
      (AREA_PRODUCTS.includes(place.product) || passesRegions(place, filters)),
  );
}

/**
 * Show choices of the stations table.
 * @example
 * const _ = true;
 */
export type LmpShow = 'all' | 'bad' | 'speci' | 'ts' | 'vis' | 'wind' | 'old';

type ShowTest = (station: LmpStation, metric: LmpMetric) => boolean;

/** One test per Show choice. */
const SHOW_TESTS: Record<LmpShow, ShowTest> = {
  all: () => true,
  bad: (station, metric) => metricStatus(station, metric) === 'bad',
  speci: (station) => station.row.speciInLastHour,
  ts: (station) => station.row.decoded?.hasThunderstorm === true,
  vis: (station) => (station.row.decoded?.visibilityM ?? Infinity) < 5000,
  wind: ({ row }) =>
    Math.max(row.decoded?.windSpeedKt ?? 0, row.decoded?.windGustKt ?? 0) > 20,
  old: (station) => (station.row.age.minutes ?? 0) > 60,
};

/**
 * Whether a station passes the Show choice.
 *
 * @param station - Station
 * @param show - Show choice
 * @param metric - Metric the map is coloured by (for Below target)
 * @returns True to keep the row
 * @example
 * const _ = true;
 */
export function passesShow(
  station: LmpStation,
  show: LmpShow,
  metric: LmpMetric,
): boolean {
  return SHOW_TESTS[show](station, metric);
}

/**
 * Upper-case ICAO code, or empty when it is not one.
 *
 * @param value - Raw value
 * @returns Code or empty
 * @example
 * const _ = true;
 */
export function normalizeStation(value: string): string {
  const code = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]{3}$/.test(code) ? code : '';
}

/**
 * Region option of the filters (All when unknown).
 *
 * @param icao - ICAO region option
 * @returns Option with its map view
 * @example
 * const _ = true;
 */
export function regionOption(icao: string): (typeof LMP_ICAO_REGIONS)[number] {
  return (LMP_ICAO_REGIONS.find((item) => item.value === icao) ??
    LMP_ICAO_REGIONS[1]) as (typeof LMP_ICAO_REGIONS)[number];
}
