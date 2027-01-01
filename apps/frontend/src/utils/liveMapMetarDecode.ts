/**
 * Plain-language METAR / SPECI fields for the live map station table and
 * the dense station card. [Corpus: product §F37] [Corpus: ui-style]
 *
 * Client-side decode of the groups an operator scans first: wind,
 * visibility, weather, cloud, temperature / dew point, and QNH. The Decoder
 * API stays the authoritative full decode.
 */

import { parseTacOverlayFields } from '@/utils/liveMapTacParse';
import { windFields } from '@/utils/liveMapMetarDecodeWind';

export { compassPoint, windText } from '@/utils/liveMapMetarDecodeWind';
import {
  BODY_END,
  CLOUD_AMOUNT,
  CLOUD_RE,
  PRECIP_CODES,
  QNH_RE,
  TEMP_RE,
  VIS_M_RE,
  VIS_SM_RE,
  VV_RE,
  WX_DESCRIPTOR,
  WX_INTENSITY,
  WX_PHENOMENON,
  WX_RE,
} from '@/utils/liveMapMetarDecodeTables';

/** Em dash shown when a field is missing. */
export const LIVE_MAP_DECODE_MISSING = '—';

/**
 * One cloud layer from a METAR or TAF body.
 * @example
 * const _ = true;
 */
export interface CloudLayer {
  amount: string;
  baseFt: number;
  convective: 'CB' | 'TCU' | null;
}

/**
 * Plain-language METAR fields plus the numbers the table sorts and filters on.
 * @example
 * const _ = true;
 */
export interface DecodedMetar {
  wind: string;
  windSpeedKt: number | null;
  windGustKt: number | null;
  windDirectionDeg: number | null;
  visibility: string;
  visibilityM: number | null;
  weather: string;
  weatherCodes: string[];
  hasPrecipitation: boolean;
  hasThunderstorm: boolean;
  cloud: string;
  cloudLayers: CloudLayer[];
  ceilingFt: number | null;
  temperature: string;
  temperatureC: number | null;
  dewPointC: number | null;
  qnh: string;
  qnhHpa: number | null;
  cavok: boolean;
}

/**
 * Body tokens of a METAR / SPECI or TAF line, before remarks and change groups.
 *
 * @param tac - Raw TAC
 * @returns Upper-case tokens
 * @example
 * const _ = true;
 */
export function metarBodyTokens(tac: string): string[] {
  const tokens = tac.toUpperCase().replace(/=\s*$/, '').trim().split(/\s+/);
  const out: string[] = [];
  for (const token of tokens) {
    if (BODY_END.has(token)) {
      break;
    }
    out.push(token);
  }
  return out;
}

/**
 * Format feet with a thin group separator: `1 800 ft`.
 *
 * @param feet - Height in feet
 * @returns Display text
 * @example
 * const _ = true;
 */
export function formatFeet(feet: number): string {
  return `${feet.toLocaleString('en-US').replace(/,/g, ' ')} ft`;
}

/**
 * Visibility in metres from one body token.
 *
 * @param token - Candidate token such as `9999`, `6000`, `P6SM`, `1/2SM`
 * @returns Metres and whether it is a "more than" value, or null
 * @example
 * const _ = true;
 */
export function visibilityFromToken(
  token: string,
  previous = '',
): { metres: number; plus: boolean } | null {
  const metric = VIS_M_RE.exec(token);
  if (metric) {
    const value = Number(metric[1]);
    return value >= 9999
      ? { metres: 10_000, plus: true }
      : { metres: value, plus: false };
  }
  const miles = VIS_SM_RE.exec(/^\d$/.test(previous) ? `${previous} ${token}` : token);
  if (!miles) {
    return null;
  }
  const whole = Number(miles[2] ?? 0);
  const fraction = miles[3] ? Number(miles[3]) / Number(miles[4]) : 0;
  const metres = Math.round((whole + fraction) * 1609.344);
  if (miles[1] === 'P' || metres >= 9999) {
    return { metres: Math.max(metres, 10_000), plus: true };
  }
  return { metres, plus: false };
}

/**
 * Plain-language visibility: `10 km+`, `6 km`, `1.5 km`, `800 m`.
 *
 * @param metres - Visibility in metres, or null when absent
 * @param plus - True for "more than" values
 * @returns Display text
 * @example
 * const _ = true;
 */
export function visibilityText(metres: number | null, plus = false): string {
  if (metres === null) {
    return LIVE_MAP_DECODE_MISSING;
  }
  if (metres >= 10_000) {
    return plus ? '10 km+' : `${Math.round(metres / 1000)} km`;
  }
  if (metres < 1000) {
    return `${metres} m`;
  }
  const km = Math.round(metres / 100) / 10;
  return `${km} km`;
}

/**
 * Plain-language weather for one present-weather code.
 *
 * @param code - Code such as `-SHRA`, `TS`, `VCFG`
 * @returns Words, or null when the token is not weather
 * @example
 * const _ = true;
 */
export function weatherCodeText(code: string): string | null {
  const match = WX_RE.exec(code);
  if (!match || code.length < 2 || (!match[2] && !match[3])) {
    return null;
  }
  const words: string[] = [];
  if (match[1]) {
    words.push(WX_INTENSITY[match[1]] as string);
  }
  if (match[2]) {
    words.push(WX_DESCRIPTOR[match[2]] as string);
  }
  const phenomena = (match[3] as string).match(/.{2}/g) ?? [];
  const names = phenomena.map((item) => WX_PHENOMENON[item] as string);
  if (match[2] === 'TS' && names.length > 0) {
    words[words.length - 1] = 'thunderstorm with';
  }
  words.push(names.join(' and '));
  return words.filter(Boolean).join(' ');
}

/**
 * Plain-language cloud: `Few 1 800 ft, scattered 3 000 ft`.
 *
 * @param layers - Cloud layers in report order
 * @param verticalVisibilityFt - VV group height when the sky is obscured
 * @returns Display text with a capital first letter
 * @example
 * const _ = true;
 */
export function cloudText(
  layers: CloudLayer[],
  verticalVisibilityFt: number | null,
): string {
  if (verticalVisibilityFt !== null) {
    return `Sky obscured, vertical visibility ${formatFeet(verticalVisibilityFt)}`;
  }
  if (layers.length === 0) {
    return LIVE_MAP_DECODE_MISSING;
  }
  const parts = layers.map((layer) => {
    const kind =
      layer.convective === 'CB'
        ? ' cumulonimbus'
        : layer.convective === 'TCU'
          ? ' towering cumulus'
          : '';
    return `${CLOUD_AMOUNT[layer.amount]} ${formatFeet(layer.baseFt)}${kind}`;
  });
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Signed Celsius text; `M02` reads `-2`.
 *
 * @param token - Temperature token, or `//` when missing
 * @returns Display text
 */
function celsiusText(token: string): string {
  if (token === '//') {
    return LIVE_MAP_DECODE_MISSING;
  }
  return String(celsiusValue(token));
}

/**
 * Signed Celsius value for a `M?dd` token.
 *
 * @param token - Temperature token
 * @returns Degrees Celsius, or null when missing
 */
function celsiusValue(token: string): number | null {
  if (token === '//') {
    return null;
  }
  const cold = token.startsWith('M');
  const value = Number(cold ? token.slice(1) : token);
  return cold ? -value : value;
}

/** Working state while the body tokens are read. */
interface DecodeState {
  visibility: { metres: number; plus: boolean } | null;
  weatherCodes: string[];
  weatherWords: string[];
  layers: CloudLayer[];
  verticalVisibilityFt: number | null;
  noCloud: boolean;
  temperature: string;
  temperatureC: number | null;
  dewPointC: number | null;
  qnhHpa: number | null;
  cavok: boolean;
}

/**
 * Read one body token into the decode state.
 *
 * @param state - Mutable decode state
 * @param token - Current token
 * @param previous - Token before it (for `1 1/2SM`)
 */
function readToken(state: DecodeState, token: string, previous: string): void {
  if (token === 'CAVOK') {
    state.cavok = true;
    state.visibility = { metres: 10_000, plus: true };
    return;
  }
  if (readCloudToken(state, token) || readVisibilityToken(state, token, previous)) {
    return;
  }
  const temp = TEMP_RE.exec(token);
  if (temp) {
    state.temperature = `${celsiusText(temp[1] as string)} / ${celsiusText(temp[2] as string)} °C`;
    state.temperatureC = celsiusValue(temp[1] as string);
    state.dewPointC = celsiusValue(temp[2] as string);
    return;
  }
  const qnh = QNH_RE.exec(token);
  if (qnh) {
    const raw = Number(qnh[2]);
    state.qnhHpa = qnh[1] === 'Q' ? raw : Math.round((raw / 100) * 33.8639);
    return;
  }
  const words = weatherCodeText(token);
  if (words) {
    state.weatherCodes.push(token);
    state.weatherWords.push(words);
  }
}

/**
 * Read a cloud, vertical-visibility, or no-cloud token.
 *
 * @param state - Mutable decode state
 * @param token - Current token
 * @returns True when the token was a cloud group
 */
function readCloudToken(state: DecodeState, token: string): boolean {
  const cloud = CLOUD_RE.exec(token);
  if (cloud) {
    state.layers.push({
      amount: cloud[1] as string,
      baseFt: Number(cloud[2]) * 100,
      convective: (cloud[3] as 'CB' | 'TCU' | undefined) ?? null,
    });
    return true;
  }
  const vv = VV_RE.exec(token);
  if (vv) {
    state.verticalVisibilityFt = Number(vv[1]) * 100;
    return true;
  }
  if (token === 'NSC' || token === 'NCD' || token === 'SKC' || token === 'CLR') {
    state.noCloud = true;
    return true;
  }
  return false;
}

/**
 * Read the first prevailing-visibility token.
 *
 * @param state - Mutable decode state
 * @param token - Current token
 * @param previous - Token before it
 * @returns True when the token was visibility
 */
function readVisibilityToken(
  state: DecodeState,
  token: string,
  previous: string,
): boolean {
  if (state.visibility !== null || /^\d{6}Z$/.test(token)) {
    return false;
  }
  const visibility = visibilityFromToken(token, previous);
  if (!visibility) {
    return false;
  }
  state.visibility = visibility;
  return true;
}

/**
 * Lowest broken / overcast base or vertical visibility.
 *
 * @param layers - Cloud layers
 * @param verticalVisibilityFt - VV height
 * @returns Ceiling in feet, or null
 */
function ceilingOf(
  layers: CloudLayer[],
  verticalVisibilityFt: number | null,
): number | null {
  const bases = layers
    .filter((layer) => layer.amount === 'BKN' || layer.amount === 'OVC')
    .map((layer) => layer.baseFt);
  if (verticalVisibilityFt !== null) {
    bases.push(verticalVisibilityFt);
  }
  return bases.length === 0 ? null : Math.min(...bases);
}

/**
 * Cloud display text including the CAVOK and no-cloud cases.
 *
 * @param state - Finished decode state
 * @returns Cloud column text
 */
function cloudDisplay(state: DecodeState): string {
  if (state.cavok) {
    return 'CAVOK';
  }
  if (state.noCloud && state.layers.length === 0) {
    return 'No cloud';
  }
  return cloudText(state.layers, state.verticalVisibilityFt);
}

/**
 * Weather display text including the CAVOK and nil cases.
 *
 * @param state - Finished decode state
 * @returns Weather column text with a capital first letter
 */
function weatherDisplay(state: DecodeState): string {
  if (state.weatherWords.length === 0) {
    return state.cavok || state.visibility !== null
      ? 'No significant weather'
      : LIVE_MAP_DECODE_MISSING;
  }
  const text = state.weatherWords.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * True when a present-weather code carries precipitation.
 *
 * @param code - Weather code that already passed `weatherCodeText`
 * @returns Whether any phenomenon pair is precipitation
 * @example
 * const _ = true;
 */
export function codeHasPrecipitation(code: string): boolean {
  const phenomena = WX_RE.exec(code)?.[3] ?? '';
  return (phenomena.match(/.{2}/g) ?? []).some((pair) => PRECIP_CODES.has(pair));
}

/**
 * Decode the plain-language fields of one METAR, SPECI, or TAF body.
 *
 * @param tac - Raw TAC
 * @returns Decoded fields; dashes where a group is absent
 * @example
 * const _ = true;
 */
export function decodeMetarFields(tac: string): DecodedMetar {
  const tokens = metarBodyTokens(tac);
  const overlay = parseTacOverlayFields(tokens.join(' '));
  const state: DecodeState = {
    visibility: null,
    weatherCodes: [],
    weatherWords: [],
    layers: [],
    verticalVisibilityFt: null,
    noCloud: false,
    temperature: LIVE_MAP_DECODE_MISSING,
    temperatureC: null,
    dewPointC: null,
    qnhHpa: null,
    cavok: false,
  };
  tokens.forEach((token, index) => {
    readToken(state, token, tokens[index - 1] ?? '');
  });
  return {
    ...windFields(overlay.wind),
    visibility: state.visibility
      ? visibilityText(state.visibility.metres, state.visibility.plus)
      : LIVE_MAP_DECODE_MISSING,
    visibilityM: state.visibility ? state.visibility.metres : null,
    weather: weatherDisplay(state),
    weatherCodes: state.weatherCodes,
    hasPrecipitation: state.weatherCodes.some(codeHasPrecipitation),
    hasThunderstorm: state.weatherCodes.some((code) => code.includes('TS')),
    cloud: cloudDisplay(state),
    cloudLayers: state.layers,
    ceilingFt: ceilingOf(state.layers, state.verticalVisibilityFt),
    temperature: state.temperature,
    temperatureC: state.temperatureC,
    dewPointC: state.dewPointC,
    qnh: state.qnhHpa === null ? LIVE_MAP_DECODE_MISSING : `${state.qnhHpa} hPa`,
    qnhHpa: state.qnhHpa,
    cavok: state.cavok,
  };
}
