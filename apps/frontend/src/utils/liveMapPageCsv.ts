/**
 * CSV export of the rows the Live map stations table shows. Cells that a
 * spreadsheet could run as a formula get a leading apostrophe.
 * [Corpus: ui-style §Live map] [Corpus: tech-spec TR-16]
 */

import {
  LMP_COL_AGE,
  LMP_COL_CLOUD,
  LMP_COL_LATEST,
  LMP_COL_NAME,
  LMP_COL_QNH,
  LMP_COL_QNH_UNIT,
  LMP_COL_STATION,
  LMP_COL_TAF,
  LMP_COL_TEMP,
  LMP_COL_VIS,
  LMP_COL_WEATHER,
  LMP_COL_WIND,
  LMP_COL_PCT_UNIT,
  LMP_METRIC_MT,
  LMP_METRIC_TT,
} from '@/utils/liveMapPageCopy';
import type { LmpStation } from '@/utils/liveMapPageMetrics';
import {
  ageCell,
  cloudCell,
  latestUtc,
  pctCell,
  qnhCell,
  tafCell,
  tempCell,
  visibilityCell,
  weatherCell,
  windCell,
} from '@/utils/liveMapPageRows';

/** Name of the downloaded file. */
export const LMP_CSV_FILE = 'live-map-stations.csv';

/**
 * One CSV cell, quoted, with formula starts neutralised.
 *
 * @param value - Cell text
 * @returns Safe CSV cell
 * @example
 * const _ = true;
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * CSV text of stations with every table column.
 *
 * @param stations - Rows shown
 * @returns CSV with a header line
 * @example
 * const _ = true;
 */
export function stationsCsv(stations: readonly LmpStation[]): string {
  const head = [
    LMP_COL_STATION,
    LMP_COL_NAME,
    LMP_COL_LATEST,
    LMP_COL_AGE,
    LMP_COL_WEATHER,
    LMP_COL_CLOUD,
    LMP_COL_TEMP,
    `${LMP_COL_QNH} ${LMP_COL_QNH_UNIT}`,
    LMP_COL_WIND,
    LMP_COL_VIS,
    LMP_COL_TAF,
    `${LMP_METRIC_MT} ${LMP_COL_PCT_UNIT}`,
    `${LMP_METRIC_TT} ${LMP_COL_PCT_UNIT}`,
  ];
  const lines = stations.map(({ code, name, row, health }) => {
    const d = row.decoded;
    return [
      code,
      name,
      latestUtc(row),
      ageCell(row),
      weatherCell(d),
      cloudCell(d),
      tempCell(d),
      qnhCell(d),
      windCell(d),
      visibilityCell(d),
      tafCell(row),
      pctCell(health?.mt ?? null),
      pctCell(health?.tt ?? null),
    ];
  });
  return [head, ...lines].map((cells) => cells.map(csvCell).join(',')).join('\r\n');
}

/**
 * Download stations as a CSV file in the browser.
 *
 * @param stations - Rows shown
 * @example
 * const _ = true;
 */
export function downloadStationsCsv(stations: readonly LmpStation[]): void {
  const blob = new Blob([stationsCsv(stations)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = LMP_CSV_FILE;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
