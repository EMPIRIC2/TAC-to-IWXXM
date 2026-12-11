/**
 * Active warnings strip under the live map table. [Corpus: product §F37]
 *
 * Lists SIGMET, VAA, TCA, VONA and AIRMET places that are valid now, with a
 * one-line plain-language summary parsed from the TAC. With the health
 * overlay on, silent stations (grade F, no METAR) are appended.
 */

import type { LivePlace } from '@/models/liveMap';
import { stationIsSilent, type LiveMapHealthEntry } from '@/utils/liveMapHealthGrade';
import { productLabel } from '@/utils/liveMapPaint';
import {
  placeIsActiveNow,
  resolveReportValidity,
  type ReportValidity,
} from '@/utils/liveMapValidity';

/** Severity order: first is most severe. */
export const LIVE_MAP_WARNING_PRODUCTS = [
  'sigmet',
  'vaa',
  'tca',
  'vona',
  'airmet',
] as const;
/** Strip title. */
export const LIVE_MAP_WARNINGS_TITLE = 'Active warnings';
/** Empty state. */
export const LIVE_MAP_WARNINGS_EMPTY = 'No active warnings in view.';
/** Link that turns every hazard layer on. */
export const LIVE_MAP_WARNINGS_SHOW_ALL = 'Show all on map';
/** Card title for a station that sent nothing. */
export const LIVE_MAP_WARNING_SILENT = 'Station silent';
/** Body copy for a silent station card. */
export const LIVE_MAP_WARNING_SILENT_BODY = 'Grade F, no METAR in the last 6 h.';

/**
 * One card in the strip.
 * @example
 * const _ = true;
 */
export type WarningCard = {
  id: string;
  product: string;
  productLabel: string;
  title: string;
  validTo: string;
  summary: string;
  severity: number;
  validToMs: number | null;
  placeKey: string;
};

const PHENOMENA: Array<[RegExp, string]> = [
  [/\b(?:OBSC|EMBD|FRQ|SQL)?\s*TS(?:GR)?\b/, 'thunderstorms'],
  [/\bSEV TURB\b/, 'severe turbulence'],
  [/\bMOD TURB\b/, 'moderate turbulence'],
  [/\bSEV ICE\b/, 'severe icing'],
  [/\bMOD ICE\b/, 'moderate icing'],
  [/\bSEV MTW\b/, 'severe mountain wave'],
  [/\bMOD MTW\b/, 'moderate mountain wave'],
  [/\bHVY DS\b/, 'heavy duststorm'],
  [/\bHVY SS\b/, 'heavy sandstorm'],
  [/\bVA CLD\b|\bVA ADVISORY\b|\bVOLCANIC ASH\b/, 'volcanic ash'],
  [/\bRDOACT CLD\b/, 'radioactive cloud'],
  [/\bVOLCANO OBSERVATORY NOTICE\b/, 'volcano'],
  [/\bTC ADVISORY\b|\bTC\s+[A-Z]+\b/, 'tropical cyclone'],
  [/\bMTN OBSC\b/, 'mountains obscured'],
  [/\bSFC WSPD\b/, 'surface wind'],
  [/\bSFC VIS\b/, 'surface visibility'],
  [/\bBKN CLD\b|\bOVC CLD\b/, 'low cloud'],
];

/**
 * Hours and minutes left before the warning ends.
 *
 * @param validToMs - End of validity
 * @param nowMs - Clock
 * @returns `2 h 10 min left`, `40 min left`, or `ends now`
 * @example
 * const _ = true;
 */
export function hoursLeftText(validToMs: number, nowMs: number): string {
  const minutes = Math.round((validToMs - nowMs) / 60_000);
  if (minutes <= 0) {
    return 'ends now';
  }
  if (minutes < 60) {
    return `${minutes} min left`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h left` : `${hours} h ${rest} min left`;
}

/**
 * Valid-to clock text: `16:00Z`.
 *
 * @param validToMs - End of validity
 * @returns Display text
 * @example
 * const _ = true;
 */
export function validToClock(validToMs: number): string {
  const date = new Date(validToMs);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}Z`;
}

/**
 * FIR or centre plus sequence number from the warning text.
 *
 * @param tac - Warning text
 * @param product - Product id
 * @returns `Piarco FIR (TTZP) · SIGMET 3` style title, or the product label
 * @example
 * const _ = true;
 */
export function warningTitle(tac: string, product: string): string {
  const text = tac.toUpperCase().replace(/\s+/g, ' ');
  const where = warningPlace(text);
  const sequence = warningSequence(text);
  const label = productLabel(product);
  const sequenceText = sequence ? `${label} ${sequence}` : label;
  return where ? `${where} · ${sequenceText}` : sequenceText;
}

/**
 * Centre (VAAC / TCAC) or FIR name for the title.
 *
 * @param text - Upper-case, space-normalised warning text
 * @returns `Piarco FIR (TTZP)`, `Washington`, or an empty string
 */
function warningPlace(text: string): string {
  const centre = /\b(?:VAAC|TCAC):\s*([A-Z ]+?)(?=\s+[A-Z]+:|$)/.exec(text)?.[1];
  if (centre) {
    return titleCase(centre.trim());
  }
  const fir = /\b([A-Z]{4})\s+([A-Z][A-Z ]+?)\s+FIR\b/.exec(text);
  if (!fir) {
    return '';
  }
  return `${titleCase((fir[2] as string).trim())} FIR (${fir[1]})`;
}

/**
 * Advisory number, notice number, or SIGMET / AIRMET sequence.
 *
 * @param text - Upper-case, space-normalised warning text
 * @returns Sequence text, or an empty string
 */
function warningSequence(text: string): string {
  const numbered = /\b(?:ADVISORY NR|NOTICE NUMBER):\s*(\S+)/.exec(text)?.[1];
  if (numbered) {
    return numbered;
  }
  const sequence = /\b(?:SIGMET|AIRMET)\s+(?:([A-Z]+)\s+)?(\d+)\b/.exec(text);
  if (!sequence) {
    return '';
  }
  return [sequence[1], sequence[2]].filter(Boolean).join(' ');
}

/**
 * Movement words: `moving E at 15 kt` or `stationary`.
 *
 * @param text - Upper-case, space-normalised warning text
 * @returns Words, or null when the text has no movement group
 */
function movementText(text: string): string | null {
  const movement = /\bMOV:?\s+([NESW]{1,3})\s+(\d+)\s*(KT|KMH)\b/.exec(text);
  if (movement) {
    return `moving ${movement[1]} at ${movement[2]} ${(movement[3] as string).toLowerCase()}`;
  }
  return /\bSTNR\b/.test(text) ? 'stationary' : null;
}

/**
 * Title-case a shouted name: `PIARCO` → `Piarco`.
 *
 * @param text - Upper-case words
 * @returns Title-cased words
 */
function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * One-line plain-language summary: phenomenon, levels, movement, change.
 *
 * @param tac - Warning text
 * @returns Summary, or the first TAC line when nothing parses
 * @example
 * const _ = true;
 */
export function warningSummary(tac: string): string {
  const text = tac.toUpperCase().replace(/\s+/g, ' ').trim();
  const parts: string[] = [];
  const phenomenon = PHENOMENA.find(([pattern]) => pattern.test(text));
  if (phenomenon) {
    const name = /\b(?:TC|VOLCANO):\s*([A-Z0-9-]+)/.exec(text)?.[1];
    parts.push(name ? `${phenomenon[1]} ${titleCase(name)}` : phenomenon[1]);
  }
  const levels = /\b(SFC|FL\d{3})\/(FL\d{3})\b/.exec(text);
  const top = /\bTOP\s+(?:ABV\s+|BLW\s+)?(FL\d{3})\b/.exec(text);
  if (levels) {
    parts.push(`${levels[1]} to ${levels[2]}`);
  } else if (top) {
    parts.push(`tops ${top[1]}`);
  }
  const movement = movementText(text);
  if (movement) {
    parts.push(movement);
  }
  const change = /\b(INTSF|WKN|NC)\b/.exec(text)?.[1];
  if (change) {
    parts.push(
      { INTSF: 'intensifying', WKN: 'weakening', NC: 'no change' }[change] as string,
    );
  }
  if (parts.length === 0) {
    return (tac.trim().split(/\r?\n/)[0] as string).slice(0, 120);
  }
  const line = parts.join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * Card for one active warning place.
 *
 * @param place - Hazard or advisory place
 * @param nowMs - Clock
 * @returns Card, or null when the place is not active now
 * @example
 * const _ = true;
 */
export function warningCardFor(place: LivePlace, nowMs: number): WarningCard | null {
  const severity = (LIVE_MAP_WARNING_PRODUCTS as readonly string[]).indexOf(
    place.product,
  );
  if (severity < 0 || !placeIsActiveNow(place, nowMs)) {
    return null;
  }
  const report = place.reports[0] as LivePlace['reports'][number];
  // placeIsActiveNow() above already proved the validity window resolves.
  const validToMs = (resolveReportValidity(report) as ReportValidity).validToMs;
  return {
    id: `${place.product}-${place.place_key}-${report.observed_at}`,
    product: place.product,
    productLabel: productLabel(place.product),
    title: warningTitle(report.tac, place.product),
    validTo: `${validToClock(validToMs)} · ${hoursLeftText(validToMs, nowMs)}`,
    summary: warningSummary(report.tac),
    severity,
    validToMs,
    placeKey: place.place_key,
  };
}

/**
 * Cards for every active warning in view, most severe and soonest-ending first.
 *
 * @param places - Visible places
 * @param nowMs - Clock
 * @returns Sorted cards
 * @example
 * const _ = true;
 */
export function activeWarningCards(
  places: readonly LivePlace[],
  nowMs: number,
): WarningCard[] {
  const cards: WarningCard[] = [];
  for (const place of places) {
    const card = warningCardFor(place, nowMs);
    if (card) {
      cards.push(card);
    }
  }
  return cards.sort(
    (left, right) =>
      left.severity - right.severity ||
      (left.validToMs ?? Number.POSITIVE_INFINITY) -
        (right.validToMs ?? Number.POSITIVE_INFINITY) ||
      left.title.localeCompare(right.title),
  );
}

/**
 * "Station silent" cards for graded-F stations with no METAR.
 *
 * @param icaos - Stations in view
 * @param entries - Health overlay entries (undefined when the overlay is off)
 * @returns Cards in ICAO order
 * @example
 * const _ = true;
 */
export function silentStationCards(
  icaos: readonly string[],
  entries: Map<string, LiveMapHealthEntry> | undefined,
): WarningCard[] {
  if (!entries) {
    return [];
  }
  return [...new Set(icaos.map((icao) => icao.toUpperCase()))]
    .sort()
    .filter((icao) => stationIsSilent(entries.get(icao)))
    .map((icao) => ({
      id: `silent-${icao}`,
      product: 'silent',
      productLabel: LIVE_MAP_WARNING_SILENT,
      title: icao,
      validTo: '',
      summary: LIVE_MAP_WARNING_SILENT_BODY,
      severity: LIVE_MAP_WARNING_PRODUCTS.length,
      validToMs: null,
      placeKey: icao,
    }));
}

/**
 * Header count: `3 active warnings`, `1 active warning`, plus silent stations.
 *
 * @param warningCount - Active warning cards
 * @param silentCount - Silent station cards
 * @returns Display text
 * @example
 * const _ = true;
 */
export function warningsCountText(warningCount: number, silentCount: number): string {
  const warnings = `${warningCount} active ${warningCount === 1 ? 'warning' : 'warnings'}`;
  if (silentCount === 0) {
    return warnings;
  }
  return `${warnings} · ${silentCount} silent ${silentCount === 1 ? 'station' : 'stations'}`;
}
