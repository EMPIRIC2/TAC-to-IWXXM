/**
 * Parts of an observed space weather line: time, strength, areas, and the
 * longitudes, level or other area.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */

/** Areas in report order; the sides of the Earth stand after the longitudes. */
export const AREA_BANDS = ['HNH', 'MNH', 'EQN', 'EQS', 'MSH', 'HSH'] as const;
export const AREA_SIDES = ['DAYSIDE', 'NIGHTSIDE', 'DAYLIGHT SIDE'] as const;

/**
 * Parts of the line.
 * @example
 * // { time: '08/0100Z', strength: 'SEV', areas: ['MNH'], more: '' }
 */
export interface ObservedWeather {
  time: string;
  strength: string;
  areas: string[];
  more: string;
}

const AREAS = /\b(?:HNH|MNH|EQN|EQS|MSH|HSH|DAYSIDE|NIGHTSIDE|DAYLIGHT SIDE)\b/g;

/**
 * Read the value of `OBS SWX`.
 * @example
 * // readObserved('08/0100Z SEV MNH MSH DAYSIDE').areas; // ['MNH', 'MSH', 'DAYSIDE']
 */
export function readObserved(value: string): ObservedWeather {
  let rest = value.replace(/\s+/g, ' ').trimStart();
  const areas = Array.from(rest.matchAll(AREAS), (match) => match[0]);
  rest = rest.replace(AREAS, '').replace(/\s+/g, ' ');
  const cut = (pattern: RegExp) => {
    const text = pattern.exec(rest)?.[0] ?? '';
    rest = rest.slice(text.length).trimStart();
    return text.trimEnd();
  };
  const time = cut(/^\d[\d/]*Z?(?= |$)/);
  const strength = cut(/^(?!ABV\b|NOT\b)[A-Z]{3,}(?= |$)/);
  return { time, strength, areas, more: rest.trimEnd() };
}

/**
 * Write the value of `OBS SWX`.
 * @example
 * // writeObserved({ time: '08/0100Z', strength: 'SEV', areas: ['MNH'], more: '' });
 */
export function writeObserved(parts: ObservedWeather): string {
  const has = (area: string) => parts.areas.includes(area);
  return [
    parts.time,
    parts.strength,
    ...AREA_BANDS.filter(has),
    parts.more,
    ...AREA_SIDES.filter(has),
  ]
    .filter(Boolean)
    .join(' ');
}
