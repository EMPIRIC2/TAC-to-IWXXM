/**
 * Units of wind, visibility and pressure, and groups written as missing.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { pathOf } from './types';

/**
 * Unit chosen for each field that has two.
 * @example
 * // const units: TacUnits = { wind: 'KT', vis: 'M', qnh: 'Q' };
 */
export interface TacUnits {
  wind: 'KT' | 'MPS';
  vis: 'M' | 'SM';
  qnh: 'Q' | 'A';
}

/**
 * Name of a field that has a unit.
 * @example
 * // const name: UnitField = 'wind';
 */
export type UnitField = keyof TacUnits;

const KNOTS_PER_MPS = 1.943844;
const INHG_HUNDREDTHS_PER_HPA = 2.952998;
const METRES_PER_MILE = 1609.344;

/**
 * Whether a field has a choice of two units.
 * @example
 * // hasUnit('wind'); // true
 */
export function hasUnit(name: string): name is UnitField {
  return name === 'wind' || name === 'vis' || name === 'qnh';
}

/**
 * Whether a group says that the value is not available.
 * @example
 * // isMissing('/////KT'); // true
 */
export function isMissing(text: string): boolean {
  return /^[QA]?\/{4,9}(?:KT|MPS)?$/.test(text);
}

/**
 * A required group written as not available, or null for other groups.
 * @example
 * // missingText('wind', { wind: 'KT', vis: 'M', qnh: 'Q' }); // '/////KT'
 */
export function missingText(name: string, units: TacUnits): string | null {
  const texts: Record<string, string> = {
    wind: `/////${units.wind}`,
    vis: '////',
    cloud: '//////',
    temp: '/////',
    qnh: `${units.qnh}////`,
  };
  return texts[name] ?? null;
}

/**
 * Unit that a value is written in, or null when it does not say.
 * @example
 * // unitOf('wind', '10006MPS'); // 'MPS'
 */
export function unitOf(name: UnitField, text: string): string | null {
  const patterns: Record<UnitField, [string, RegExp][]> = {
    wind: [
      ['MPS', /MPS\b/],
      ['KT', /KT\b/],
    ],
    vis: [
      ['SM', /SM$/],
      ['M', /^\d{4}/],
    ],
    qnh: [
      ['A', /^A/],
      ['Q', /^Q/],
    ],
  };
  return patterns[name].find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/** Speeds of a wind group in the other unit. */
function windIn(text: string, unit: string): string {
  const factor = unit === 'MPS' ? 1 / KNOTS_PER_MPS : KNOTS_PER_MPS;
  const speed = (digits: string) =>
    String(Math.round(Number(digits) * factor)).padStart(2, '0');
  return text.replace(
    /^(\d{3}|VRB)(P?)(\d{2,3})(?:(GP?)(\d{2,3}))?(?:KT|MPS)/,
    (_all, from: string, over: string, mean: string, gust?: string, top?: string) =>
      from + over + speed(mean) + (gust && top ? gust + speed(top) : '') + unit,
  );
}

/** Pressure in the other unit. */
function pressureIn(text: string, unit: string): string {
  const value = Number(text.slice(1));
  if (unit === 'A') {
    return `A${Math.round(value * INHG_HUNDREDTHS_PER_HPA)}`;
  }
  // Half a hundredth of an inch is 0.17 hPa: with it, Q1013 as A2991 is Q1013 again.
  const hpa = Math.floor(value / INHG_HUNDREDTHS_PER_HPA + 0.17);
  return `Q${String(hpa).padStart(4, '0')}`;
}

/** Metres as statute miles: whole miles from 3, quarters below that. */
function milesOf(text: string): string | null {
  if (!/^\d{4}$/.test(text) || text === '9999') {
    return null;
  }
  const miles = Number(text) / METRES_PER_MILE;
  if (miles >= 3) {
    return `${Math.round(miles)}SM`;
  }
  const quarters = Math.max(1, Math.round(miles * 4));
  const whole = Math.floor(quarters / 4);
  const part = ['', '1/4', '1/2', '3/4'][quarters % 4] as string;
  return `${[whole ? String(whole) : '', part].filter(Boolean).join(' ')}SM`;
}

/** Statute miles as metres, rounded down to the steps that a report uses. */
function metresOf(text: string): string | null {
  const match = /^(?:(\d+) )?(\d+)(?:\/(\d+))?SM$/.exec(text);
  if (!match) {
    return null;
  }
  const miles = Number(match[1] ?? 0) + Number(match[2]) / Number(match[3] ?? 1);
  const metres = miles * METRES_PER_MILE;
  if (metres >= 10_000) {
    return '9999';
  }
  const step = metres < 800 ? 50 : metres < 5000 ? 100 : 1000;
  return String(Math.floor(metres / step) * step).padStart(4, '0');
}

/**
 * The same value in the other unit, or null when no exact code exists.
 * @param name - Field
 * @param text - Value
 * @param unit - Unit to write
 * @example
 * // inUnit('wind', '10012KT', 'MPS'); // '10006MPS'
 */
export function inUnit(name: UnitField, text: string, unit: string): string | null {
  const now = unitOf(name, text);
  if (now === null || now === unit) {
    return text;
  }
  if (isMissing(text)) {
    const units = { wind: 'KT', vis: 'M', qnh: 'Q', [name]: unit } as TacUnits;
    return missingText(name, units);
  }
  if (name === 'wind') {
    return windIn(text, unit);
  }
  if (name === 'qnh') {
    return /^.\d{4}$/.test(text) ? pressureIn(text, unit) : text;
  }
  return unit === 'SM' ? milesOf(text) : metresOf(text);
}

/**
 * Complete bare digits with the chosen unit, and a time with its Z.
 * @param id - Field
 * @param value - Typed value
 * @param units - Chosen units
 * @example
 * // completed('qnh', '1013', units); // 'Q1013'
 */
export function completed(id: string, value: string, units: TacUnits): string {
  const text = value.trim();
  const endings: Record<string, [RegExp, string, string]> = {
    wind: [/^(?:\d{3}|VRB)\d{2,3}(?:G\d{2,3})?$/, '', units.wind],
    qnh: [/^\d{4}$/, units.qnh, ''],
    vis: [/^(?:\d+ )?\d{1,2}(?:\/\d{1,2})?$/, '', units.vis === 'SM' ? 'SM' : ''],
    time: [/^\d{6}$/, '', 'Z'],
    at: [/^\d{4}$/, '', 'Z'],
  };
  const ending = endings[pathOf(id).name];
  return ending?.[0].test(text) ? ending[1] + text + ending[2] : text;
}
