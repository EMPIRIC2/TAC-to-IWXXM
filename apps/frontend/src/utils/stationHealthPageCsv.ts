/**
 * Station health Beta page CSV export of the rows shown, with every metric.
 * Cells that a spreadsheet would read as a formula get a leading quote.
 * [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
 */

import type { HealthStation } from './stationHealthOverviewApi';
import { SH, SH_METRIC_NAMES, SH_OTHER_COLS } from './stationHealthPageCopy';
import { lowestText } from './stationHealthPageCells';
import { ALL_METRICS } from './stationHealthPageModel';

/**
 * Make one CSV cell safe: no formula start, quotes doubled, always quoted.
 *
 * @param value - Cell value
 * @returns Quoted cell
 * @example
 * const _ = true;
 */
export function csvCell(value: string | number | boolean | null): string {
  const text = value === null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

const HEADER = [
  SH.station,
  SH.name,
  SH.country,
  SH.icaoRegion,
  SH.wmoRegion,
  SH.cmoMembers,
  SH_OTHER_COLS.wmo.label,
  ...ALL_METRICS.map((m) => `${SH_METRIC_NAMES[m]} (%)`),
  SH_OTHER_COLS.lowest.label,
  SH_OTHER_COLS.received.label,
  SH_OTHER_COLS.converted.label,
  SH_OTHER_COLS.errors.label,
  SH_OTHER_COLS.warnings.label,
  SH_OTHER_COLS.top_issue.label,
];

/**
 * Values of one station row.
 *
 * @param s - Station
 * @returns Values
 * @example
 * const _ = true;
 */
function rowValues(s: HealthStation): (string | number | null)[] {
  return [
    s.icao,
    s.name,
    s.country,
    s.icao_region,
    s.wmo_region,
    s.cmo_member ? 'yes' : 'no',
    s.wmo_met ? SH.met : SH.notMetCell,
    ...ALL_METRICS.map((m) => s.metrics[m]),
    lowestText(s),
    s.received,
    s.converted_pct,
    s.errors,
    s.warnings,
    s.top_issue,
  ];
}

/**
 * CSV text of the stations.
 *
 * @param rows - Stations in table order
 * @returns CSV with a header line, CRLF line ends
 * @example
 * const _ = true;
 */
export function stationsCsv(rows: readonly HealthStation[]): string {
  const lines = [HEADER, ...rows.map(rowValues)].map((values) =>
    values.map(csvCell).join(','),
  );
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Save a file in the browser.
 *
 * @param blob - Content
 * @param filename - File name
 * @example
 * const _ = true;
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
