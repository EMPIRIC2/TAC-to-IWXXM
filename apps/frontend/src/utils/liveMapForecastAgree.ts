/**
 * METAR-vs-TAF agreement for the live map station table. [Corpus: product §F37]
 *
 * Split from liveMapForecastDecode.ts to stay inside the line budget.
 */

import { LIVE_MAP_DECODE_MISSING, type DecodedMetar } from '@/utils/liveMapMetarDecode';
import type { TafInForce } from '@/utils/liveMapForecastDecode';

/**
 * Agreement between the METAR now and the TAF in force.
 *
 * Wind differs past 60° or 10 kt, visibility across the 5 km line, cloud
 * across the 1 500 ft ceiling line. The TREND-vs-outlook text compare from
 * the drill-down card is the final fallback.
 *
 * @param metar - Decoded METAR, or null
 * @param taf - TAF in force
 * @param trendDiffers - Result of compareMetarTrendToTafOutlook().differs
 * @returns `✓`, `differs`, or the first differing field name
 * @example
 * const _ = true;
 */
export function agreementText(
  metar: DecodedMetar | null,
  taf: TafInForce,
  trendDiffers: boolean,
): string {
  if (!metar || taf.status !== 'in-force' || !taf.decoded) {
    return LIVE_MAP_DECODE_MISSING;
  }
  const forecast = taf.decoded;
  if (windDiffers(metar, forecast)) {
    return 'Wind';
  }
  if (sideOf(metar.visibilityM, 5000) !== sideOf(forecast.visibilityM, 5000)) {
    return 'Vis';
  }
  if (sideOf(metar.ceilingFt, 1500) !== sideOf(forecast.ceilingFt, 1500)) {
    return 'Cloud';
  }
  return trendDiffers ? 'differs' : '✓';
}

/**
 * Which side of a threshold a value sits on; null values count as "above".
 *
 * @param value - Measured value
 * @param threshold - Dividing line
 * @returns `low` or `high`
 */
function sideOf(value: number | null, threshold: number): 'low' | 'high' {
  return value !== null && value < threshold ? 'low' : 'high';
}

/**
 * True when wind speed or direction differ past the tolerance.
 *
 * @param metar - Decoded METAR
 * @param forecast - Decoded TAF group
 * @returns Whether the wind disagrees
 */
function windDiffers(metar: DecodedMetar, forecast: DecodedMetar): boolean {
  if (metar.windSpeedKt === null || forecast.windSpeedKt === null) {
    return false;
  }
  if (Math.abs(metar.windSpeedKt - forecast.windSpeedKt) > 10) {
    return true;
  }
  if (metar.windDirectionDeg === null || forecast.windDirectionDeg === null) {
    return false;
  }
  const delta = Math.abs(metar.windDirectionDeg - forecast.windDirectionDeg) % 360;
  return (
    Math.min(delta, 360 - delta) > 60 &&
    Math.max(metar.windSpeedKt, forecast.windSpeedKt) >= 5
  );
}
