/**
 * Station health Beta page text: table cells, the verdict, the three tiles,
 * the selection line, the compare title and the table foot. A port of the
 * design script.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import type { HealthOverview, HealthStation } from './stationHealthOverviewApi';
import { confirmNote, fill, SH, SH_METRIC_NAMES } from './stationHealthPageCopy';
import {
  colKind,
  isMetric,
  type HealthColId,
  type HealthStatus,
} from './stationHealthPageModel';

/**
 * One drawn cell.
 * @example
 * const _ = true;
 */
export interface HealthCell {
  /** Text. */
  text: string;
  /** ✓ ✕ ▼ or empty. */
  mark: string;
  /** Text colour role. */
  tone: 'ok' | 'bad' | 'ink';
}

const BLANK: HealthCell = { text: '', mark: '', tone: 'ink' };

/**
 * Write a percent without a trailing `.0`.
 *
 * @param v - Percent
 * @returns Text
 * @example
 * const _ = true;
 */
export function formatPct(v: number): string {
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);
}

/**
 * Write a count with thousands commas.
 *
 * @param v - Count
 * @returns Text
 * @example
 * const _ = true;
 */
export function formatCount(v: number): string {
  return v.toLocaleString('en-US');
}

/**
 * Lowest-metric text such as "TAF timeliness 0%".
 *
 * @param s - Station
 * @returns Text, or empty when no metric applies
 * @example
 * const _ = true;
 */
export function lowestText(s: HealthStation): string {
  return s.lowest
    ? `${SH_METRIC_NAMES[s.lowest.metric_id]} ${formatPct(s.lowest.pct)}%`
    : '';
}

/**
 * Cell for a number that is bad below the target.
 *
 * @param v - Value or null
 * @param target - Target percent
 * @returns Cell
 * @example
 * const _ = true;
 */
function pctCell(v: number | null, target: number): HealthCell {
  if (v === null) {
    return BLANK;
  }
  const bad = v < target;
  return { text: formatPct(v), mark: bad ? '▼' : '', tone: bad ? 'bad' : 'ink' };
}

/**
 * Cell for the WMO standards column.
 *
 * @param met - Whether met
 * @returns Cell
 * @example
 * const _ = true;
 */
function stdCell(met: boolean): HealthCell {
  return met
    ? { text: SH.met, mark: '✓', tone: 'ok' }
    : { text: SH.notMetCell, mark: '✕', tone: 'bad' };
}

/**
 * Cell for the lowest metric column.
 *
 * @param s - Station
 * @param target - Target percent
 * @returns Cell
 * @example
 * const _ = true;
 */
function lowCell(s: HealthStation, target: number): HealthCell {
  if (!s.lowest) {
    return BLANK;
  }
  const bad = s.lowest.pct < target;
  return { text: lowestText(s), mark: bad ? '▼' : '', tone: bad ? 'bad' : 'ink' };
}

/**
 * Cell of a count column: received, errors (bad above 0) or warnings.
 *
 * @param s - Station
 * @param col - Column
 * @returns Cell
 * @example
 * const _ = true;
 */
function countCell(s: HealthStation, col: HealthColId): HealthCell {
  const v = col === 'errors' ? s.errors : col === 'received' ? s.received : s.warnings;
  const bad = col === 'errors' && v > 0;
  return { text: formatCount(v), mark: bad ? '✕' : '', tone: bad ? 'bad' : 'ink' };
}

/**
 * Cell of one station and column.
 *
 * @param s - Station
 * @param col - Column
 * @param target - Target percent
 * @returns Cell
 * @example
 * const _ = true;
 */
export function healthCell(
  s: HealthStation,
  col: HealthColId,
  target: number,
): HealthCell {
  if (isMetric(col)) {
    return pctCell(s.metrics[col], target);
  }
  const kind = colKind(col);
  if (kind === 'std') {
    return stdCell(s.wmo_met);
  }
  if (kind === 'low') {
    return lowCell(s, target);
  }
  if (kind === 'conv') {
    return pctCell(s.converted_pct, target);
  }
  if (kind === 'text') {
    return { text: s.top_issue ?? '', mark: '', tone: 'ink' };
  }
  return countCell(s, col);
}

/**
 * Verdict panel content.
 * @example
 * const _ = true;
 */
export interface HealthVerdictModel {
  /** Colour role. */
  tone: 'ok' | 'bad' | 'neutral';
  /** Big line. */
  head: string;
  /** Line under it. */
  sub: string;
  /** "Show the N" text, or null. */
  action: string | null;
}

/**
 * Most station ids a verdict line lists before "and N more".
 * @example
 * const _ = true;
 */
export const MAX_LISTED_IDS = 12;

/**
 * Ids of stations that fail a test, joined; at most
 * {@link MAX_LISTED_IDS}, then "and N more".
 *
 * @param scope - Stations
 * @param fails - Test
 * @returns "TTPP, TAPA" or "A, …, L and 3 more"
 * @example
 * const _ = true;
 */
function idList(
  scope: readonly HealthStation[],
  fails: (s: HealthStation) => boolean,
): string {
  const ids = scope.filter(fails).map((s) => s.icao);
  const shown = ids.slice(0, MAX_LISTED_IDS).join(', ');
  const rest = ids.length - MAX_LISTED_IDS;
  return rest > 0 ? `${shown}${fill(SH.andMore, { n: rest })}` : shown;
}

/**
 * Verdict of the stations in scope.
 *
 * @param scope - Stations in scope
 * @param period - Period name such as "Last 30 days"
 * @returns Verdict
 * @example
 * const _ = true;
 */
export function healthVerdict(
  scope: readonly HealthStation[],
  period: string,
): HealthVerdictModel {
  const n = scope.length;
  const met = scope.filter((s) => s.wmo_met).length;
  if (n === 0) {
    return { tone: 'neutral', head: SH.noMatchHead, sub: SH.noMatchSub, action: null };
  }
  if (met === n) {
    return {
      tone: 'ok',
      head: fill(SH.allMetHead, { n }),
      sub: `${period}.`,
      action: null,
    };
  }
  return {
    tone: 'bad',
    head: fill(SH.someMetHead, { met, n }),
    sub: `${period}. ${SH.notMet}${idList(scope, (s) => !s.wmo_met)}.`,
    action: fill(SH.showThe, { n: n - met }),
  };
}

/**
 * One tile under the verdict.
 * @example
 * const _ = true;
 */
export interface HealthTile {
  /** Status it shows when pressed. */
  status: Exclude<HealthStatus, 'all' | 'ok' | 'bad'>;
  /** Small label. */
  label: string;
  /** Big line. */
  big: string;
  /** Line under it. */
  sub: string;
  /** ✓ or ✕. */
  mark: string;
  /** Colour of the line under it. */
  tone: 'ok' | 'bad';
}

/**
 * Tile for a met / not met test.
 *
 * @param scope - Stations
 * @param status - Tile status
 * @param label - Tile label
 * @param met - Test
 * @returns Tile
 * @example
 * const _ = true;
 */
function metTile(
  scope: readonly HealthStation[],
  status: 'rep' | 'qual',
  label: string,
  met: (s: HealthStation) => boolean,
): HealthTile {
  const n = scope.length;
  const count = scope.filter(met).length;
  const all = count === n;
  return {
    status,
    label,
    big: fill(SH.tileMet, { met: count, n }),
    sub: all ? SH.allMet : `${SH.notMet}${idList(scope, (s) => !met(s))}`,
    mark: all ? '✓' : '✕',
    tone: all ? 'ok' : 'bad',
  };
}

/**
 * The three tiles: reporting, data quality, converter.
 *
 * @param scope - Stations in scope
 * @returns Tiles
 * @example
 * const _ = true;
 */
export function healthTiles(scope: readonly HealthStation[]): HealthTile[] {
  const withErrors = scope.filter((s) => s.errors > 0);
  const sum = withErrors.reduce((total, s) => total + s.errors, 0);
  const worst = [...withErrors].sort((a, b) => b.errors - a.errors)[0];
  return [
    metTile(scope, 'rep', SH.tileRep, (s) => s.reporting_met),
    metTile(scope, 'qual', SH.tileQual, (s) => s.quality_met),
    {
      status: 'conv',
      label: SH.tileConv,
      big: fill(SH.tileErrors, { e: sum, s: withErrors.length }),
      sub: worst ? fill(SH.tileMost, { id: worst.icao, n: worst.errors }) : SH.noErrors,
      mark: worst ? '✕' : '✓',
      tone: worst ? 'bad' : 'ok',
    },
  ];
}

/**
 * Line next to the Compare button.
 *
 * @param count - Number selected
 * @returns Text
 * @example
 * const _ = true;
 */
export function selectionText(count: number): string {
  if (count === 0) {
    return SH.selNone;
  }
  return fill(SH.selCount, { n: count }) + (count === 4 ? SH.selMost : '');
}

/**
 * Compare button text.
 *
 * @param sel - Selected ids
 * @returns Text
 * @example
 * const _ = true;
 */
export function compareLabel(sel: readonly string[]): string {
  if (sel.length === 0) {
    return SH.compare;
  }
  return sel.length === 1
    ? fill(SH.viewOne, { id: sel[0] as string })
    : fill(SH.compareN, { n: sel.length });
}

/**
 * Compare section title.
 *
 * @param stations - Compared stations
 * @returns Title
 * @example
 * const _ = true;
 */
export function compareTitle(stations: readonly HealthStation[]): string {
  const first = stations[0] as HealthStation;
  return stations.length === 1
    ? fill(SH.cmpOne, { id: first.icao, name: first.name })
    : fill(SH.cmpMany, { n: stations.length });
}

/**
 * Table foot line.
 *
 * @param shown - Rows shown
 * @param total - All stations
 * @param ranked - Whether sorted by rank
 * @param target - Target percent
 * @param note - Target to-do note
 * @returns Text
 * @example
 * const _ = true;
 */
export function footText(
  shown: number,
  total: number,
  ranked: boolean,
  target: number,
  note: string,
): string {
  const count =
    fill(SH.showing, { x: shown, y: total }) + (ranked ? SH.notMetFirst : '');
  const tgt = fill(SH.targetFoot, { t: formatPct(target) }) + confirmNote(note, false);
  return `${count} · ${tgt} · ${SH.blankCell}`;
}

/**
 * Summary line of the Needs action section.
 *
 * @param openIncidents - Open incidents
 * @param setupTasks - Setup tasks
 * @returns Text
 * @example
 * const _ = true;
 */
export function needsActionLine(openIncidents: number, setupTasks: number): string {
  return fill(SH.actLine, {
    i: openIncidents,
    incidents: openIncidents === 1 ? SH.incident : SH.incidents,
    s: setupTasks,
    tasks: setupTasks === 1 ? SH.task : SH.tasks,
  });
}

/**
 * Needs action badge and line, by one rule (noted at `SH.actLine`): the badge
 * counts open incidents plus setup tasks, the same two numbers the line
 * names. Below-target metrics are listed in the section but not counted:
 * each one is the reason to open an incident, and the incident is the work.
 *
 * @param needs - Work items from the overview
 * @returns Badge count, setup tasks, and whether the line names work
 * @example
 * const _ = true;
 */
export function needsActionCount(needs: HealthOverview['needs_action']): {
  count: number;
  setup: number;
  line: boolean;
} {
  const setup =
    (needs.stations_without_schedule > 0 ? 1 : 0) + (needs.schematron_not_run ? 1 : 0);
  const count = needs.open_incidents + setup;
  return { count, setup, line: count > 0 || needs.below_target.length > 0 };
}

/**
 * Values the page needs whether or not the overview has loaded.
 * @example
 * const _ = true;
 */
export interface HealthPageValues {
  /** Target percent. */
  target: number;
  /** Target to-do note. */
  note: string;
  /** Stations. */
  stations: HealthStation[];
  /** Country names. */
  countries: string[];
  /** CMO criteria. */
  cmo: HealthOverview['cmo_criteria'];
  /** Whether any station is a CMO member. */
  cmoConfigured: boolean;
  /** "Not yet" list of the Beta notice. */
  notYet: string[];
}

/**
 * Page values from the overview, with defaults before it loads.
 *
 * @param data - Overview, or null
 * @returns Values
 * @example
 * const _ = true;
 */
export function pageValues(data: HealthOverview | null): HealthPageValues {
  const target = data ? data.target_pct : 95;
  const note = data ? data.target_note : SH.defaultTargetNote;
  const stations = data ? data.stations : [];
  return {
    target,
    note,
    stations,
    countries: data ? data.countries : [],
    cmo: data
      ? data.cmo_criteria
      : { label: SH.defaultCmoLabel, configured: false, note: SH.defaultCmoNote },
    cmoConfigured: stations.some((s) => s.cmo_member),
    notYet: [
      ...SH.notYet,
      `${formatPct(target)}% ${SH.targetItem}${confirmNote(note, false)}`,
    ],
  };
}
