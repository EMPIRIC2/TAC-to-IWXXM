/**
 * Colour-by metrics of the Live map page: values, on-target status, legend
 * texts and the verdict, as the design script defines them. Below target is
 * a value under 95 %, or a latest METAR older than 60 min.
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: product §F37]
 */

import type { StationRow } from '@/utils/liveMapStationRows';
import {
  LMP_COLOURED_BY,
  LMP_LEGEND_AGE_BAD,
  LMP_LEGEND_AGE_NONE,
  LMP_LEGEND_AGE_OK,
  LMP_LEGEND_PCT_BAD,
  LMP_LEGEND_PCT_NONE,
  LMP_LEGEND_PCT_OK,
  LMP_MANY_WARNINGS,
  LMP_METRIC_AGE,
  LMP_METRIC_MT,
  LMP_METRIC_TT,
  LMP_METRIC_SYNTAX,
  LMP_METRIC_XSD,
  LMP_NONE_IN_PERIOD,
  LMP_NO_WARNINGS,
  LMP_ONE_WARNING,
  LMP_VERDICT_BAD_MANY,
  LMP_VERDICT_BAD_ONE,
  LMP_VERDICT_OK,
} from '@/utils/liveMapPageCopy';

/**
 * Metric the map is coloured by.
 * @example
 * const _ = true;
 */
export type LmpMetric = 'age' | 'mt' | 'tt' | 'xsd';

/**
 * Status of one value against its target.
 * @example
 * const _ = true;
 */
export type LmpStatus = 'ok' | 'bad' | 'none';

/** Lowest share (%) that is on target. */
export const LMP_TARGET_PCT = 95;
/** Oldest latest METAR (minutes) that is on target. */
export const LMP_TARGET_AGE_MIN = 60;

/**
 * Metrics in the order of the Colour by select.
 * @example
 * const _ = true;
 */
export const LMP_METRICS: readonly { id: LmpMetric; label: string }[] = [
  { id: 'age', label: LMP_METRIC_AGE },
  { id: 'mt', label: LMP_METRIC_MT },
  { id: 'tt', label: LMP_METRIC_TT },
  { id: 'xsd', label: LMP_METRIC_XSD },
];

/**
 * Station health scores of one station (percent, or null when none).
 * @example
 * const _ = true;
 */
export interface LmpHealth {
  /** METAR timeliness. */
  mt: number | null;
  /** TAF timeliness. */
  tt: number | null;
  /** IWXXM XSD pass. */
  xsd: number | null;
  /** TAC syntax valid. */
  syntax: number | null;
  /** METAR availability. */
  avail: number | null;
  /** Whether the station has a schedule. */
  hasSchedule: boolean;
}

/**
 * One station on the page: its table row and its health scores.
 * @example
 * const _ = true;
 */
export interface LmpStation {
  /** ICAO code. */
  code: string;
  /** Airport name. */
  name: string;
  /** Latitude. */
  lat: number;
  /** Longitude. */
  lng: number;
  /** Decoded newest observation and forecast. */
  row: StationRow;
  /** Health scores, when the API has them. */
  health: LmpHealth | null;
}

/**
 * Name of a metric.
 *
 * @param metric - Metric id
 * @returns Name shown to the operator
 * @example
 * const _ = true;
 */
export function metricLabel(metric: LmpMetric): string {
  return (LMP_METRICS.find((item) => item.id === metric) as { label: string }).label;
}

/**
 * Raw number of a metric at a station.
 *
 * @param station - Station
 * @param metric - Metric id
 * @returns Minutes for age, percent for the rest, or null
 * @example
 * const _ = true;
 */
export function metricNumber(station: LmpStation, metric: LmpMetric): number | null {
  if (metric === 'age') {
    return station.row.age.minutes;
  }
  return station.health ? station.health[metric] : null;
}

/**
 * Percent text: `100%`.
 *
 * @param value - Percent or null
 * @returns Text, or an empty string
 * @example
 * const _ = true;
 */
export function pctText(value: number | null): string {
  return value === null ? '' : `${Math.round(value)}%`;
}

/**
 * Display value of a metric: `4 min`, `100%`, or empty.
 *
 * @param station - Station
 * @param metric - Metric id
 * @returns Text
 * @example
 * const _ = true;
 */
export function metricText(station: LmpStation, metric: LmpMetric): string {
  const value = metricNumber(station, metric);
  if (metric === 'age') {
    return value === null ? '' : `${value} min`;
  }
  return pctText(value);
}

/**
 * Status of a percent against the 95 % target.
 *
 * @param value - Percent or null
 * @returns Status
 * @example
 * const _ = true;
 */
export function pctStatus(value: number | null): LmpStatus {
  if (value === null) {
    return 'none';
  }
  return value < LMP_TARGET_PCT ? 'bad' : 'ok';
}

/**
 * Status of a metric at a station.
 *
 * @param station - Station
 * @param metric - Metric id
 * @returns Status
 * @example
 * const _ = true;
 */
export function metricStatus(station: LmpStation, metric: LmpMetric): LmpStatus {
  const value = metricNumber(station, metric);
  if (metric !== 'age') {
    return pctStatus(value);
  }
  if (value === null) {
    return 'none';
  }
  return value > LMP_TARGET_AGE_MIN ? 'bad' : 'ok';
}

/**
 * Legend texts of a metric.
 *
 * @param metric - Metric id
 * @returns On target, below target and no data texts
 * @example
 * const _ = true;
 */
export function legendTexts(metric: LmpMetric): {
  ok: string;
  bad: string;
  none: string;
} {
  if (metric === 'age') {
    return {
      ok: LMP_LEGEND_AGE_OK,
      bad: LMP_LEGEND_AGE_BAD,
      none: LMP_LEGEND_AGE_NONE,
    };
  }
  return { ok: LMP_LEGEND_PCT_OK, bad: LMP_LEGEND_PCT_BAD, none: LMP_LEGEND_PCT_NONE };
}

/**
 * Sentence about the active warnings in view.
 *
 * @param count - Active warnings
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function warningsText(count: number): string {
  if (count === 0) {
    return LMP_NO_WARNINGS;
  }
  return count === 1
    ? LMP_ONE_WARNING
    : LMP_MANY_WARNINGS.replace('{n}', String(count));
}

/**
 * The verdict panel model.
 * @example
 * const _ = true;
 */
export interface LmpVerdict {
  /** Panel tone. */
  tone: 'bad' | 'info';
  /** Big line. */
  head: string;
  /** Line under it. */
  sub: string;
  /** First station below target, when there is one. */
  first: LmpStation | null;
}

/**
 * Verdict for the stations in view.
 *
 * @param stations - Stations in view
 * @param metric - Metric id
 * @param warnings - Active warnings in view
 * @returns Verdict
 * @example
 * const _ = true;
 */
export function buildVerdict(
  stations: readonly LmpStation[],
  metric: LmpMetric,
  warnings: number,
): LmpVerdict {
  const name = metricLabel(metric);
  const bad = stations.filter((station) => metricStatus(station, metric) === 'bad');
  const tail = warningsText(warnings);
  const first = bad[0];
  if (!first) {
    return {
      tone: 'info',
      head: LMP_VERDICT_OK,
      sub: `${LMP_COLOURED_BY} ${name}. ${tail}`,
      first: null,
    };
  }
  const template = bad.length === 1 ? LMP_VERDICT_BAD_ONE : LMP_VERDICT_BAD_MANY;
  return {
    tone: 'bad',
    head: template
      .replace('{n}', String(bad.length))
      .replace('{m}', String(stations.length)),
    sub: `${first.code} · ${name} ${metricText(first, metric)}. ${tail}`,
    first,
  };
}

/**
 * Score rows of the Selected station list, without availability.
 *
 * @param health - Health scores or null
 * @returns Name and percent pairs
 * @example
 * const _ = true;
 */
export function healthRows(health: LmpHealth | null): [string, number | null][] {
  const h = health ?? { mt: null, tt: null, syntax: null, xsd: null };
  return [
    [LMP_METRIC_MT, h.mt],
    [LMP_METRIC_TT, h.tt],
    [LMP_METRIC_SYNTAX, h.syntax],
    [LMP_METRIC_XSD, h.xsd],
  ];
}

/**
 * Tag and line text of the Selected station row.
 *
 * @param station - Station
 * @param metric - Metric id
 * @returns Tag text, status and the sentence after the name
 * @example
 * const _ = true;
 */
export function selectedSummary(
  station: LmpStation,
  metric: LmpMetric,
): { tag: string; status: LmpStatus; head: string; tail: string } {
  const value = metricText(station, metric);
  const name = metricLabel(metric);
  return {
    tag: value || '–',
    status: metricStatus(station, metric),
    head: station.name ? `${station.code} · ${station.name}` : station.code,
    tail: value ? `${name} ${value}.` : `${name}${LMP_NONE_IN_PERIOD}`,
  };
}

/**
 * The selected station, or the first one when it is not in view.
 *
 * @param stations - Stations in view
 * @param code - Selected code
 * @returns Station or null
 * @example
 * const _ = true;
 */
export function pickStation(
  stations: readonly LmpStation[],
  code: string,
): LmpStation | null {
  return stations.find((station) => station.code === code) ?? stations[0] ?? null;
}
