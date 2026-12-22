/**
 * Dense station card helpers: key grid cells, slot chip, report ticks.
 * [Corpus: product §F37/F9/F39]
 */

import type { LiveReport } from '@/models/liveMap';
import {
  LIVE_MAP_TAF_CADENCE_HOURS,
  observationAgeText,
  trendText,
} from '@/utils/liveMapForecastDecode';
import { decodeMetarFields, LIVE_MAP_DECODE_MISSING } from '@/utils/liveMapMetarDecode';

/**
 * Health numbers the chip row may show.
 * @example
 * const _ = true;
 */
export type StationSlotCounts = { numerator: number; denominator: number } | null;

/**
 * Tier 1 row fields the card reads.
 * @example
 * const _ = true;
 */
export type HealthTier1Row = {
  id?: string;
  band: string;
  numerator?: number;
  denominator?: number;
};

/**
 * Key-value cells for the dense card grid.
 *
 * @param metarTac - Newest METAR / SPECI text, or undefined
 * @param observedAt - Observation stamp, or undefined
 * @param nowMs - Clock
 * @returns Eight cells in grid order
 * @example
 * const _ = true;
 */
export function stationKeyCells(
  metarTac: string | undefined,
  observedAt: string | undefined,
  nowMs: number,
): Array<{ id: string; label: string; value: string }> {
  // An empty body decodes to a dash in every field.
  const decoded = decodeMetarFields(metarTac ?? '');
  const age = observationAgeText(observedAt, nowMs);
  const observed =
    age.minutes === null
      ? LIVE_MAP_DECODE_MISSING
      : `${new Date(observedAt as string).toISOString().slice(11, 16)}Z · ${age.text}`;
  return [
    { id: 'wind', label: 'Wind', value: decoded.wind },
    { id: 'vis', label: 'Vis', value: decoded.visibility },
    { id: 'weather', label: 'Weather', value: decoded.weather },
    { id: 'cloud', label: 'Cloud', value: decoded.cloud },
    { id: 'temp', label: 'T / Td', value: decoded.temperature },
    { id: 'qnh', label: 'QNH', value: decoded.qnh },
    { id: 'obs', label: 'Obs', value: observed },
    { id: 'trend', label: 'Trend', value: trendText(metarTac) },
  ];
}

/**
 * Slot-count chip text: `METAR slots 5/6 (6 h)`.
 *
 * @param slots - Availability numerator and denominator, or null
 * @returns Chip text, or null when health data is absent
 * @example
 * const _ = true;
 */
export function slotChipText(slots: StationSlotCounts): string | null {
  if (!slots || slots.denominator <= 0) {
    return null;
  }
  return `METAR slots ${slots.numerator}/${slots.denominator} (${LIVE_MAP_TAF_CADENCE_HOURS} h)`;
}

/**
 * METAR availability numbers from the Tier 1 rows, when present.
 *
 * @param tier1 - Tier 1 dimension rows
 * @returns Slot counts, or null
 * @example
 * const _ = true;
 */
export function metarSlotCounts(tier1: HealthTier1Row[]): StationSlotCounts {
  const row = tier1.find((item) => item.id === 'metar_availability');
  if (!row || row.numerator === undefined || row.denominator === undefined) {
    return null;
  }
  return { numerator: row.numerator, denominator: row.denominator };
}

/**
 * Lint and IWXXM ticks for one cached report, where the cache carries them.
 *
 * @param report - Cached report
 * @returns Tick labels in display order
 * @example
 * const _ = true;
 */
export function reportTicks(
  report: LiveReport,
): Array<{ id: string; text: string; ok: boolean }> {
  const ticks: Array<{ id: string; text: string; ok: boolean }> = [];
  if (Array.isArray(report.issues)) {
    const count = report.issues.length;
    ticks.push(
      count === 0
        ? { id: 'lint', text: 'Lint ✓', ok: true }
        : {
            id: 'lint',
            text: `Lint: ${count} ${count === 1 ? 'issue' : 'issues'}`,
            ok: false,
          },
    );
  }
  if (report.iwxxm !== undefined) {
    ticks.push(
      report.iwxxm
        ? { id: 'iwxxm', text: 'IWXXM ✓', ok: true }
        : { id: 'iwxxm', text: 'IWXXM pending', ok: false },
    );
  }
  return ticks;
}
