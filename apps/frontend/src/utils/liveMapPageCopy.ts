/**
 * Operator copy of the Beta Live map page (`/live-map`), word for word from
 * the design. `[Confirm …]` items are owner to-dos and stay visible.
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: product §F37]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Page title. */
export const LMP_TITLE = 'Live map';
/** Data source and status line under the title. */
export const LMP_SUB = 'Aviation Weather Center · not for operational use';
/** Word before the data time in the sub line. */
export const LMP_UPDATED = 'updated';
/** Filters button. */
export const LMP_FILTERS = 'Filters';

/** Beta notice summary sentence. */
export const LMP_NOTICE_SUMMARY = 'Still being tested. Not for operational use.';
/** Beta notice: parts that work. */
export const LMP_NOTICE_WORKS: readonly string[] = [
  'Latest METAR and TAF for each station, from Aviation Weather Center',
  'Colour stations by report age, timeliness or IWXXM XSD pass',
  'Station details and the stations table',
];
/** Beta notice: parts that do not work yet. */
export const LMP_NOTICE_NOT_YET: readonly string[] = [
  '[Confirm which layers are not live yet, e.g. SIGMET, AIRMET and advisories]',
  '[Confirm: export of the current view]',
];

/** Filter labels. */
export const LMP_ICAO_REGION = 'ICAO region';
/** Tooltip of the ICAO region label. */
export const LMP_ICAO_REGION_TIP = 'ICAO air navigation region. CAR is the Caribbean.';
/** Filter label. */
export const LMP_PRODUCT = 'Product';
/** Filter label. */
export const LMP_PERIOD = 'Period';
/** Disclosure that shows the other filters. */
export const LMP_MORE_FILTERS = 'More filters';
/** Filter label. */
export const LMP_WMO_REGION = 'WMO region';
/** Tooltip of the WMO region label. */
export const LMP_WMO_REGION_TIP =
  'WMO Regional Association. Region IV covers North and Central America and the Caribbean.';
/** Filter label. */
export const LMP_WMO_SUBREGION = 'WMO sub-region';
/** Layers legend. */
export const LMP_LAYERS = 'Layers';
/** "All" option text. */
export const LMP_ALL = 'All';
/** "All products" option text. */
export const LMP_ALL_PRODUCTS = 'All products';

/** Verdict head when stations are below target; `{n}` and `{m}` are counts. */
export const LMP_VERDICT_BAD_ONE = '{n} of {m} stations is below target';
/** Verdict head when more than one station is below target. */
export const LMP_VERDICT_BAD_MANY = '{n} of {m} stations are below target';
/** Verdict head when no station is below target. */
export const LMP_VERDICT_OK = 'No station is below target';
/** Verdict head while the station health scores load. */
export const LMP_METRICS_LOADING = 'Loading station metrics…';
/** Verdict head when the station health scores could not be loaded. */
export const LMP_METRICS_FAILED = 'Station metrics could not be loaded.';
/** Verdict line under {@link LMP_METRICS_FAILED}. */
export const LMP_METRICS_FAILED_SUB = 'The map still shows the latest reports.';
/** Verdict sub line start when nothing is below target. */
export const LMP_COLOURED_BY = 'Coloured by';
/** No active warning in view. */
export const LMP_NO_WARNINGS = 'No active warnings in view.';
/** One active warning in view. */
export const LMP_ONE_WARNING = '1 active warning in view.';
/** Count of active warnings; `{n}` is the count. */
export const LMP_MANY_WARNINGS = '{n} active warnings in view.';
/** Verdict button start; the ICAO code follows. */
export const LMP_SHOW = 'Show';

/** Accessible name of the map section. */
export const LMP_MAP_LABEL = 'Map';
/** Zoom buttons. */
export const LMP_ZOOM_IN = 'Zoom in';
/** Zoom buttons. */
export const LMP_ZOOM_OUT = 'Zoom out';
/** Legend select label. */
export const LMP_COLOUR_BY = 'Colour by';
/** Attribution link text. */
export const LMP_ATTRIBUTION = 'OpenStreetMap contributors, ODbL';
/** Words after a metric when a station has no value. */
export const LMP_NO_DATA = 'no data';

/** Metric names. */
export const LMP_METRIC_AGE = 'Latest METAR age';
/** Metric names. */
export const LMP_METRIC_MT = 'METAR timeliness';
/** Metric names. */
export const LMP_METRIC_TT = 'TAF timeliness';
/** Metric names. */
export const LMP_METRIC_XSD = 'IWXXM XSD pass';
/** Selected station row name. */
export const LMP_METRIC_SYNTAX = 'TAC syntax valid';
/** Selected station row name. */
export const LMP_METRIC_AVAIL = 'METAR availability';
/** Availability value when the station has no schedule. */
export const LMP_NO_SCHEDULE = 'No schedule';

/** Legend texts for the age metric. */
export const LMP_LEGEND_AGE_OK = '60 min or newer';
/** Legend texts for the age metric. */
export const LMP_LEGEND_AGE_BAD = 'Older than 60 min';
/** Legend texts for the age metric. */
export const LMP_LEGEND_AGE_NONE = 'No report';
/** Legend texts for the percentage metrics. */
export const LMP_LEGEND_PCT_OK = '95% or above';
/** Legend texts for the percentage metrics. */
export const LMP_LEGEND_PCT_BAD = 'Below 95%';
/** Legend texts for the percentage metrics. */
export const LMP_LEGEND_PCT_NONE = 'None in period';

/** Selected station kicker. */
export const LMP_SELECTED = 'Selected station';
/** Line end when the station has no value for the metric. */
export const LMP_NONE_IN_PERIOD = ': none in this period.';
/** Button to the Station health page. */
export const LMP_STATION_HEALTH = 'Station health';
/** Button to the Live feed page. */
export const LMP_VIEW_REPORTS = 'View reports';

/** Stations section kicker. */
export const LMP_STATIONS = 'Stations in view';
/** Stations section line; `{n}` is the count. */
export const LMP_STATIONS_LINE = '{n} stations with their latest METAR.';
/** Stations section line for one station. */
export const LMP_STATIONS_LINE_ONE = '1 station with its latest METAR.';
/** Show select label. */
export const LMP_SHOW_LABEL = 'Show';
/** Column toggle. */
export const LMP_ALL_COLUMNS = 'All columns';
/** Column toggle. */
export const LMP_FEWER_COLUMNS = 'Fewer columns';
/** Export button. */
export const LMP_EXPORT = 'Export (CSV)';
/** Footnote under the tables. */
export const LMP_FOOTNOTE =
  'A blank cell means the metric does not apply, for example no TAF issued. Timeliness uses the same rules as Station health.';
/** Empty table text when no station is in view. */
export const LMP_EMPTY = 'No stations in view.';
/** Empty table text when the Show choice keeps no station. */
export const LMP_NO_MATCH = 'No station matches this choice.';

/** Show options. */
export const LMP_SHOW_ALL = 'All stations';
/** Show options. */
export const LMP_SHOW_BAD = 'Below target';
/** Show options. */
export const LMP_SHOW_SPECI = 'SPECI in the last hour';
/** Show options. */
export const LMP_SHOW_TS = 'Thunderstorm';
/** Show options. */
export const LMP_SHOW_VIS = 'Visibility below 5,000 m';
/** Show options. */
export const LMP_SHOW_WIND = 'Wind above 20 kt';
/** Show options. */
export const LMP_SHOW_OLD = 'Older than 60 min';

/** Column headings. */
export const LMP_COL_STATION = 'Station';
/** CSV heading of the name column. */
export const LMP_COL_NAME = 'Name';
/** Column headings. */
export const LMP_COL_LATEST = 'Latest METAR (UTC)';
/** Column headings. */
export const LMP_COL_AGE = 'Age (min)';
/** Column headings. */
export const LMP_COL_WEATHER = 'Weather';
/** Column headings. */
export const LMP_COL_CLOUD = 'Cloud (ft)';
/** Column headings. */
export const LMP_COL_TEMP = 'Temp / dew (°C)';
/** Column headings. */
export const LMP_COL_QNH = 'QNH';
/** Column headings: unit after QNH. */
export const LMP_COL_QNH_UNIT = '(hPa)';
/** Tooltip of QNH. */
export const LMP_QNH_TIP =
  'Air pressure adjusted to sea level. Pilots set their altimeters to it.';
/** Column headings. */
export const LMP_COL_WIND = 'Wind (° / kt)';
/** Column headings. */
export const LMP_COL_VIS = 'Visibility (m)';
/** Column headings. */
export const LMP_COL_TAF = 'TAF in force';
/** Tooltip of TAF in force. */
export const LMP_TAF_TIP = 'Yes when a TAF for this station is valid right now.';
/** Column headings: unit after a timeliness name. */
export const LMP_COL_PCT_UNIT = '(%)';
/** Tooltip of METAR timeliness. */
export const LMP_MT_TIP =
  'Share of METARs received from 15 min before to 6 min after observation time. [confirm against the CAR / CMO rule]';
/** Tooltip of TAF timeliness. */
export const LMP_TT_TIP =
  'Share of TAFs received 30 to 60 min before their validity starts. [confirm against the CAR / CMO rule]';

/** Weather cell when the METAR has no present weather. */
export const LMP_WX_NONE = 'None';
/** TAF in force cell values. */
export const LMP_YES = 'Yes';
/** TAF in force cell values. */
export const LMP_NO = 'No';

/** Region chip labels by ICAO region option. */
export const LMP_REGION_CHIPS: Readonly<Record<string, string>> = {
  CAR: 'CAR · Caribbean',
  all: 'All regions',
  AFI: 'AFI · Africa',
  APAC: 'APAC · Asia and Pacific',
  EUR: 'EUR/NAT · Europe and North Atlantic',
  MID: 'MID · Middle East',
  NAM: 'NAM · North America',
  SAM: 'SAM · South America',
};

/** WMO Regional Association option labels. */
export const LMP_WMO_REGIONS: Readonly<Record<string, string>> = {
  IV: 'IV North and Central America, Caribbean',
  I: 'I Africa',
  II: 'II Asia',
  III: 'III South America',
  V: 'V South-West Pacific',
  VI: 'VI Europe',
};

/** Layer checkbox labels. */
export const LMP_LAYER_LABELS: Readonly<Record<string, string>> = {
  airmet: 'AIRMET',
  sigmet: 'SIGMET',
  vaa: 'Volcanic ash',
  tca: 'Tropical cyclone',
  vona: 'Volcano notice',
  temps: 'Temperatures',
};

/** Period option labels. */
export const LMP_PERIODS: Readonly<Record<string, string>> = {
  latest: 'Latest',
  '1h': 'Last hour',
  '3h': 'Last 3 hours',
  '6h': 'Last 6 hours',
  '12h': 'Last 12 hours',
};

/**
 * Catalog entries for the operator copy guard.
 * @example
 * const _ = true;
 */
export const LIVE_MAP_PAGE_COPY: OperatorVisibleCopyEntry[] = [
  ['title', LMP_TITLE],
  ['sub', LMP_SUB],
  ['updated', LMP_UPDATED],
  ['filters', LMP_FILTERS],
  ['notice-summary', LMP_NOTICE_SUMMARY],
  ...LMP_NOTICE_WORKS.map((text, index) => [`notice-works-${index}`, text]),
  ...LMP_NOTICE_NOT_YET.map((text, index) => [`notice-not-yet-${index}`, text]),
  ['icao-region', LMP_ICAO_REGION],
  ['icao-region-tip', LMP_ICAO_REGION_TIP],
  ['product', LMP_PRODUCT],
  ['period', LMP_PERIOD],
  ['more-filters', LMP_MORE_FILTERS],
  ['wmo-region', LMP_WMO_REGION],
  ['wmo-region-tip', LMP_WMO_REGION_TIP],
  ['wmo-subregion', LMP_WMO_SUBREGION],
  ['layers', LMP_LAYERS],
  ['all', LMP_ALL],
  ['all-products', LMP_ALL_PRODUCTS],
  ['verdict-bad-one', LMP_VERDICT_BAD_ONE],
  ['verdict-bad-many', LMP_VERDICT_BAD_MANY],
  ['verdict-ok', LMP_VERDICT_OK],
  ['metrics-loading', LMP_METRICS_LOADING],
  ['metrics-failed', LMP_METRICS_FAILED],
  ['metrics-failed-sub', LMP_METRICS_FAILED_SUB],
  ['coloured-by', LMP_COLOURED_BY],
  ['no-warnings', LMP_NO_WARNINGS],
  ['one-warning', LMP_ONE_WARNING],
  ['many-warnings', LMP_MANY_WARNINGS],
  ['show', LMP_SHOW],
  ['map', LMP_MAP_LABEL],
  ['zoom-in', LMP_ZOOM_IN],
  ['zoom-out', LMP_ZOOM_OUT],
  ['colour-by', LMP_COLOUR_BY],
  ['attribution', LMP_ATTRIBUTION],
  ['no-data', LMP_NO_DATA],
  ['metric-age', LMP_METRIC_AGE],
  ['metric-mt', LMP_METRIC_MT],
  ['metric-tt', LMP_METRIC_TT],
  ['metric-xsd', LMP_METRIC_XSD],
  ['metric-syntax', LMP_METRIC_SYNTAX],
  ['metric-avail', LMP_METRIC_AVAIL],
  ['no-schedule', LMP_NO_SCHEDULE],
  ['legend-age-ok', LMP_LEGEND_AGE_OK],
  ['legend-age-bad', LMP_LEGEND_AGE_BAD],
  ['legend-age-none', LMP_LEGEND_AGE_NONE],
  ['legend-pct-ok', LMP_LEGEND_PCT_OK],
  ['legend-pct-bad', LMP_LEGEND_PCT_BAD],
  ['legend-pct-none', LMP_LEGEND_PCT_NONE],
  ['selected', LMP_SELECTED],
  ['none-in-period', LMP_NONE_IN_PERIOD],
  ['station-health', LMP_STATION_HEALTH],
  ['view-reports', LMP_VIEW_REPORTS],
  ['stations', LMP_STATIONS],
  ['stations-line', LMP_STATIONS_LINE],
  ['stations-line-one', LMP_STATIONS_LINE_ONE],
  ['show-label', LMP_SHOW_LABEL],
  ['all-columns', LMP_ALL_COLUMNS],
  ['fewer-columns', LMP_FEWER_COLUMNS],
  ['export', LMP_EXPORT],
  ['footnote', LMP_FOOTNOTE],
  ['empty', LMP_EMPTY],
  ['no-match', LMP_NO_MATCH],
  ['show-all', LMP_SHOW_ALL],
  ['show-bad', LMP_SHOW_BAD],
  ['show-speci', LMP_SHOW_SPECI],
  ['show-ts', LMP_SHOW_TS],
  ['show-vis', LMP_SHOW_VIS],
  ['show-wind', LMP_SHOW_WIND],
  ['show-old', LMP_SHOW_OLD],
  ['col-station', LMP_COL_STATION],
  ['col-name', LMP_COL_NAME],
  ['col-latest', LMP_COL_LATEST],
  ['col-age', LMP_COL_AGE],
  ['col-weather', LMP_COL_WEATHER],
  ['col-cloud', LMP_COL_CLOUD],
  ['col-temp', LMP_COL_TEMP],
  ['col-qnh', LMP_COL_QNH],
  ['col-qnh-unit', LMP_COL_QNH_UNIT],
  ['qnh-tip', LMP_QNH_TIP],
  ['col-wind', LMP_COL_WIND],
  ['col-vis', LMP_COL_VIS],
  ['col-taf', LMP_COL_TAF],
  ['taf-tip', LMP_TAF_TIP],
  ['col-pct-unit', LMP_COL_PCT_UNIT],
  ['mt-tip', LMP_MT_TIP],
  ['tt-tip', LMP_TT_TIP],
  ['wx-none', LMP_WX_NONE],
  ['yes', LMP_YES],
  ['no', LMP_NO],
  ...Object.entries(LMP_REGION_CHIPS).map(([key, text]) => [
    `region-chip-${key}`,
    text,
  ]),
  ...Object.entries(LMP_WMO_REGIONS).map(([key, text]) => [`wmo-region-${key}`, text]),
  ...Object.entries(LMP_LAYER_LABELS).map(([key, text]) => [`layer-${key}`, text]),
  ...Object.entries(LMP_PERIODS).map(([key, text]) => [`period-${key}`, text]),
].map(([id, text]) => ({ id: `live-map-page.${id}`, text: text as string }));
