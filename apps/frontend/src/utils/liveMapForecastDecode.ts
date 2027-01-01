/**
 * TAF-in-force, METAR trend, and schedule helpers for the live map station
 * table. [Corpus: product §F37] [Corpus: ui-style]
 *
 * The TAF period that covers "now" is built from the base forecast plus the
 * FM and BECMG groups that have taken effect; an active TEMPO is appended.
 * Validity times come from liveMapValidity so month wrap stays consistent.
 */

import {
  decodeMetarFields,
  LIVE_MAP_DECODE_MISSING,
  visibilityFromToken,
  weatherCodeText,
  type DecodedMetar,
} from '@/utils/liveMapMetarDecode';
import { CLOUD_RE, VV_RE } from '@/utils/liveMapMetarDecodeTables';
import {
  parseValidityStamp,
  stampFromDayHourMinute,
  validityFromTac,
} from '@/utils/liveMapValidity';

/** Hours between scheduled TAF issues. */
export const LIVE_MAP_TAF_CADENCE_HOURS = 6;
/** Age in minutes after which a METAR counts as stale. */
export const LIVE_MAP_STALE_MINUTES = 60;
/** Copy for a TAF whose validity has not started. */
export const LIVE_MAP_TAF_NOT_STARTED = 'Not yet in force';
/** Copy for a TAF whose validity has ended. */
export const LIVE_MAP_TAF_EXPIRED = 'Expired';
/** Copy for a NOSIG trend. */
export const LIVE_MAP_TREND_NOSIG = 'No significant change';

const FM_RE = /^FM(\d{2})(\d{2})(\d{2})$/;
const PERIOD_RE = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/;
const PROB_RE = /^PROB(\d{2})$/;
const CHANGE_WORD: Record<string, string> = {
  BECMG: 'Becoming',
  TEMPO: 'Temporarily',
  FM: 'From',
  PROB: 'Chance of',
};

/**
 * One forecast segment of a TAF.
 * @example
 * const _ = true;
 */
export interface TafSegment {
  kind: 'base' | 'FM' | 'BECMG' | 'TEMPO' | 'PROB';
  probability: number | null;
  fromMs: number | null;
  toMs: number | null;
  tokens: string[];
}

/**
 * Forecast in force now, with the words the table shows.
 * @example
 * const _ = true;
 */
export interface TafInForce {
  status: 'none' | 'not-started' | 'in-force' | 'expired';
  text: string;
  decoded: DecodedMetar | null;
  temporary: DecodedMetar | null;
}

/**
 * Split a TAF into its base forecast and change groups.
 *
 * @param tac - TAF text
 * @param issuedAt - Issue stamp for month and year
 * @returns Segments in report order; empty when the TAF has no body
 * @example
 * const _ = true;
 */
export function splitTafSegments(tac: string, issuedAt: string): TafSegment[] {
  const anchor = parseValidityStamp(issuedAt);
  const tokens = tac.toUpperCase().replace(/=\s*$/, '').trim().split(/\s+/);
  const validity = validityFromTac(tac, issuedAt);
  const segments: TafSegment[] = [];
  let current: TafSegment = {
    kind: 'base',
    probability: null,
    fromMs: validity?.validFromMs ?? null,
    toMs: validity?.validToMs ?? null,
    tokens: [],
  };
  let skipHeader = true;
  let pendingProb: number | null = null;
  for (const token of tokens) {
    const next = startSegment(token, pendingProb, anchor);
    if (next) {
      segments.push(current);
      current = next;
      pendingProb = null;
      skipHeader = false;
      continue;
    }
    const prob = PROB_RE.exec(token);
    if (prob) {
      pendingProb = Number(prob[1]);
      continue;
    }
    if (!skipsToken(current, token, anchor, skipHeader)) {
      current.tokens.push(token);
    }
  }
  segments.push(current);
  return segments.filter(
    (segment) => segment.kind !== 'base' || segment.tokens.length > 0,
  );
}

/**
 * Start a change-group segment when the token is FM, BECMG, or TEMPO.
 *
 * @param token - Current token
 * @param pendingProb - PROB value read just before, if any
 * @param anchor - Issue epoch for FM stamps
 * @returns New segment, or null when the token does not start one
 */
function startSegment(
  token: string,
  pendingProb: number | null,
  anchor: number | null,
): TafSegment | null {
  const fm = FM_RE.exec(token);
  if (fm && anchor !== null) {
    return {
      kind: 'FM',
      probability: null,
      fromMs: stampFromDayHourMinute(
        Number(fm[1]),
        Number(fm[2]),
        Number(fm[3]),
        anchor,
      ),
      toMs: null,
      tokens: [],
    };
  }
  if (token === 'BECMG' || token === 'TEMPO') {
    return {
      kind: pendingProb === null ? token : 'PROB',
      probability: pendingProb,
      fromMs: null,
      toMs: null,
      tokens: [],
    };
  }
  return null;
}

/**
 * True when a token is a period or a header word rather than weather.
 *
 * @param segment - Segment being filled
 * @param token - Current token
 * @param anchor - Issue epoch
 * @param inHeader - True while the TAF header is being read
 * @returns Whether to drop the token
 */
function skipsToken(
  segment: TafSegment,
  token: string,
  anchor: number | null,
  inHeader: boolean,
): boolean {
  return readPeriod(segment, token, anchor) || (inHeader && isHeaderToken(token));
}

/**
 * Read a `ddhh/ddhh` period into a change group that still lacks one.
 *
 * @param segment - Segment being filled
 * @param token - Current token
 * @param anchor - Issue epoch
 * @returns True when the token was the period
 */
function readPeriod(
  segment: TafSegment,
  token: string,
  anchor: number | null,
): boolean {
  const period = PERIOD_RE.exec(token);
  if (!period || anchor === null) {
    return false;
  }
  if (segment.kind === 'base' || segment.fromMs !== null) {
    return segment.kind === 'base';
  }
  segment.fromMs = stampFromDayHourMinute(
    Number(period[1]),
    Number(period[2]),
    0,
    anchor,
  );
  segment.toMs = stampFromDayHourMinute(
    Number(period[3]),
    Number(period[4]),
    0,
    anchor,
  );
  return true;
}

/**
 * True for TAF header tokens that carry no weather.
 *
 * @param token - Current token
 * @returns Whether to skip it
 */
function isHeaderToken(token: string): boolean {
  return (
    token === 'TAF' ||
    token === 'AMD' ||
    token === 'COR' ||
    token === 'NIL' ||
    token === 'CNL' ||
    /^[A-Z][A-Z0-9]{3}$/.test(token) ||
    /^\d{6}Z$/.test(token)
  );
}

/**
 * Short plain-language line for a decoded forecast group.
 *
 * @param decoded - Decoded fields
 * @returns Wind, visibility, weather and cloud joined by commas
 * @example
 * const _ = true;
 */
export function forecastLine(decoded: DecodedMetar): string {
  const weather = decoded.weatherCodes.length > 0 ? decoded.weather.toLowerCase() : '';
  const parts = [decoded.wind, decoded.visibility, weather, decoded.cloud].filter(
    (part) => part !== LIVE_MAP_DECODE_MISSING && part !== '',
  );
  return parts.length === 0 ? LIVE_MAP_DECODE_MISSING : parts.join(', ');
}

/**
 * The TAF forecast that covers `now`.
 *
 * @param tac - TAF text, or undefined when the station has no TAF
 * @param issuedAt - TAF issue stamp
 * @param nowMs - Clock
 * @returns Status, words, and decoded fields
 * @example
 * const _ = true;
 */
export function tafInForce(
  tac: string | undefined,
  issuedAt: string | undefined,
  nowMs: number,
): TafInForce {
  const segments = tac && issuedAt ? splitTafSegments(tac, issuedAt) : [];
  const base = segments[0];
  if (!base || base.fromMs === null || base.toMs === null) {
    return idleForecast('none', LIVE_MAP_DECODE_MISSING);
  }
  if (nowMs < base.fromMs) {
    return idleForecast('not-started', LIVE_MAP_TAF_NOT_STARTED);
  }
  if (nowMs >= base.toMs) {
    return idleForecast('expired', LIVE_MAP_TAF_EXPIRED);
  }
  const { tokens, temporary } = applySegments(segments, nowMs);
  const decoded = decodeMetarFields(tokens.join(' '));
  const temporaryDecoded = temporary ? decodeMetarFields(temporary.join(' ')) : null;
  const text = temporaryDecoded
    ? `${forecastLine(decoded)}; temporarily ${forecastLine(temporaryDecoded)}`
    : forecastLine(decoded);
  return { status: 'in-force', text, decoded, temporary: temporaryDecoded };
}

/**
 * Forecast result with no decoded groups.
 *
 * @param status - Why nothing is in force
 * @param text - Words for the table cell
 * @returns Idle forecast
 */
function idleForecast(status: TafInForce['status'], text: string): TafInForce {
  return { status, text, decoded: null, temporary: null };
}

/**
 * Fold the change groups that have taken effect into the base forecast.
 *
 * @param segments - Base segment first, then change groups
 * @param nowMs - Clock
 * @returns Tokens in force and an active TEMPO group, if any
 */
function applySegments(
  segments: TafSegment[],
  nowMs: number,
): { tokens: string[]; temporary: string[] | null } {
  let tokens = [...(segments[0] as TafSegment).tokens];
  let temporary: string[] | null = null;
  for (const segment of segments.slice(1)) {
    if (segment.kind === 'FM' && segment.fromMs !== null && segment.fromMs <= nowMs) {
      tokens = [...segment.tokens];
    } else if (
      segment.kind === 'BECMG' &&
      segment.toMs !== null &&
      segment.toMs <= nowMs
    ) {
      tokens = mergeForecastTokens(tokens, segment.tokens);
    } else if (segment.kind === 'TEMPO' && coversNow(segment, nowMs)) {
      temporary = segment.tokens;
    }
  }
  return { tokens, temporary };
}

const WIND_TOKEN = /^(?:VRB|\d{3})\d{2,3}(?:G\d{2,3})?KT$/;
const NO_CLOUD = new Set(['NSC', 'NCD', 'SKC', 'CLR']);

/**
 * Which forecast element a token describes.
 *
 * @param token - Forecast token
 * @returns Element kinds; CAVOK covers visibility, weather and cloud
 * @example
 * const _ = true;
 */
export function forecastTokenKinds(token: string): Set<string> {
  if (token === 'CAVOK') {
    return new Set(['vis', 'wx', 'cloud']);
  }
  if (WIND_TOKEN.test(token)) {
    return new Set(['wind']);
  }
  if (CLOUD_RE.test(token) || VV_RE.test(token) || NO_CLOUD.has(token)) {
    return new Set(['cloud']);
  }
  if (visibilityFromToken(token)) {
    return new Set(['vis']);
  }
  if (weatherCodeText(token)) {
    return new Set(['wx']);
  }
  return new Set(['other']);
}

/**
 * Replace the elements a BECMG group changes; keep the rest of the base.
 *
 * @param base - Tokens in force before the change
 * @param change - Tokens of the change group
 * @returns Merged tokens
 * @example
 * const _ = true;
 */
export function mergeForecastTokens(base: string[], change: string[]): string[] {
  const changed = new Set<string>();
  change.forEach((token) => {
    forecastTokenKinds(token).forEach((kind) => changed.add(kind));
  });
  const kept = base.filter(
    (token) => ![...forecastTokenKinds(token)].some((kind) => changed.has(kind)),
  );
  return [...kept, ...change];
}

/**
 * True when a change group's period covers the clock.
 *
 * @param segment - Change group
 * @param nowMs - Clock
 * @returns Whether it applies now
 */
function coversNow(segment: TafSegment, nowMs: number): boolean {
  return (
    segment.fromMs !== null &&
    segment.toMs !== null &&
    nowMs >= segment.fromMs &&
    nowMs < segment.toMs
  );
}

/**
 * METAR change group (TREND): `NOSIG`, or `BECMG` / `TEMPO` with its groups.
 *
 * @param tac - METAR or SPECI text
 * @returns Raw change-group text, or null when the report has none
 * @example
 * const _ = true;
 */
export function extractMetarChangeGroup(tac: string): string | null {
  const text = tac.toUpperCase().replace(/=\s*$/, '').replace(/\s+/g, ' ').trim();
  const body = text.split(' RMK ')[0] as string;
  const match = /\b(NOSIG|(?:BECMG|TEMPO)\b.*)$/.exec(body);
  if (!match) {
    return null;
  }
  return (match[1] as string).replace(/^TREND\s+/, '').trim();
}

/**
 * Plain-language trend for the next two hours.
 *
 * @param tac - METAR or SPECI text, or undefined
 * @returns `No significant change`, `Becoming: ...`, `Temporarily: ...`, or a dash
 * @example
 * const _ = true;
 */
export function trendText(tac: string | undefined): string {
  const group = tac ? extractMetarChangeGroup(tac) : null;
  if (!group) {
    return LIVE_MAP_DECODE_MISSING;
  }
  if (group === 'NOSIG') {
    return LIVE_MAP_TREND_NOSIG;
  }
  const parts = group.split(/\s+(?=BECMG\b|TEMPO\b)/);
  return parts
    .map((part) => {
      const [word, ...rest] = part.split(' ');
      const body = rest.filter((token) => !/^(?:FM|TL|AT)\d{4}$/.test(token)).join(' ');
      const line = forecastLine(decodeMetarFields(body));
      return `${CHANGE_WORD[word as string]}: ${line}`;
    })
    .join('; ');
}

/**
 * Minutes and hours since an observation; stale past one hour.
 *
 * @param observedAt - Observation stamp
 * @param nowMs - Clock
 * @returns Short age and the stale flag
 * @example
 * const _ = true;
 */
export function observationAgeText(
  observedAt: string | undefined,
  nowMs: number,
): { text: string; stale: boolean; minutes: number | null } {
  const observed = parseValidityStamp(observedAt);
  if (observed === null) {
    return { text: LIVE_MAP_DECODE_MISSING, stale: false, minutes: null };
  }
  const minutes = Math.max(0, Math.round((nowMs - observed) / 60_000));
  const stale = minutes > LIVE_MAP_STALE_MINUTES;
  if (minutes < 60) {
    return { text: `${minutes} min`, stale, minutes };
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const text =
    rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')} min`;
  return { text, stale, minutes };
}

/**
 * Next scheduled TAF issue from the last issue plus the six-hour cadence.
 *
 * @param issuedAt - Last TAF issue stamp, or undefined when no TAF is loaded
 * @param nowMs - Clock
 * @returns `12:00Z · in 1 h 20 min`, `12:00Z · overdue 15 min`, or a dash
 * @example
 * const _ = true;
 */
export function nextTafText(issuedAt: string | undefined, nowMs: number): string {
  const issued = parseValidityStamp(issuedAt);
  if (issued === null) {
    return LIVE_MAP_DECODE_MISSING;
  }
  const dueMs = issued + LIVE_MAP_TAF_CADENCE_HOURS * 3_600_000;
  const due = new Date(dueMs);
  const clock = `${String(due.getUTCHours()).padStart(2, '0')}:${String(
    due.getUTCMinutes(),
  ).padStart(2, '0')}Z`;
  const deltaMin = Math.round((dueMs - nowMs) / 60_000);
  const span = spanText(Math.abs(deltaMin));
  return deltaMin < 0 ? `${clock} · overdue ${span}` : `${clock} · in ${span}`;
}

/**
 * Compact duration: `45 min`, `1 h`, `2 h 10 min`.
 *
 * @param minutes - Whole minutes
 * @returns Display text
 */
function spanText(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
