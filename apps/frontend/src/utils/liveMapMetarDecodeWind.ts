/**
 * Wind words for the live map METAR decoder. [Corpus: product §F37]
 *
 * Split from liveMapMetarDecode.ts to stay inside the line budget.
 */

import type { TacWindParse } from '@/utils/liveMapTacParse';
import { COMPASS } from '@/utils/liveMapMetarDecodeTables';

/** Em dash shown when a field is missing (mirrors liveMapMetarDecode). */
const MISSING = '\u2014';

/**
 * Wind fields of the decoded result.
 * @example
 * const _ = true;
 */
export interface WindFields {
  wind: string;
  windSpeedKt: number | null;
  windGustKt: number | null;
  windDirectionDeg: number | null;
}

/**
 * Sixteen-point compass label for a wind direction.
 *
 * @param degrees - From-direction in degrees true
 * @returns Compass point such as `ENE`
 * @example
 * const _ = true;
 */
export function compassPoint(degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[index] as string;
}

/**
 * Plain-language wind: compass point, knots, gusts.
 *
 * @param wind - Parsed wind group, or null when absent
 * @returns `ENE 15 kt, gusts 25`, `Variable 3 kt`, `Calm`, or a dash
 * @example
 * const _ = true;
 */
export function windText(wind: TacWindParse | null): string {
  if (!wind) {
    return MISSING;
  }
  if (wind.speedKt === 0 && !wind.variable) {
    return 'Calm';
  }
  const head = wind.variable ? 'Variable' : compassPoint(wind.directionDeg as number);
  const gusts = wind.gustKt === null ? '' : `, gusts ${wind.gustKt}`;
  return `${head} ${wind.speedKt} kt${gusts}`;
}

/**
 * Wind words and numbers for the decoded result.
 *
 * @param wind - Parsed wind group, or null
 * @returns Wind fields
 * @example
 * const _ = true;
 */
export function windFields(wind: TacWindParse | null): WindFields {
  if (!wind) {
    return {
      wind: MISSING,
      windSpeedKt: null,
      windGustKt: null,
      windDirectionDeg: null,
    };
  }
  return {
    wind: windText(wind),
    windSpeedKt: wind.speedKt,
    windGustKt: wind.gustKt,
    windDirectionDeg: wind.directionDeg,
  };
}
