/**
 * Dense station card summary: 2×4 key-value grid, chip row and action row.
 * [Corpus: product §F37/F9/F39] [Corpus: ui-style]
 */

import { observationAgeText } from '@/utils/liveMapForecastDecode';
import { LIVE_MAP_SEND_TO_CONVERTER } from '@/utils/liveMap';
import {
  slotChipText,
  stationKeyCells,
  type StationSlotCounts,
} from '@/utils/liveMapStationCard';
import {
  LIVE_MAP_DRILL_DECODE,
  LIVE_MAP_DRILL_OPEN_HEALTH,
} from '@/utils/liveMapStationDrilldown';

/** Close action label. */
export const LIVE_MAP_DRILL_CLOSE = 'Close';
/** Chip when TREND and TAF outlook disagree. */
export const LIVE_MAP_CHIP_TREND_DIFFERS = 'TREND ≠ TAF';
/** Chip when TREND and TAF outlook agree. */
export const LIVE_MAP_CHIP_TREND_AGREES = 'TREND = TAF';

/**
 * 2×4 key-value grid from the newest observation.
 *
 * @param props.metarTac - Newest METAR / SPECI text
 * @param props.observedAt - Observation stamp
 * @param props.nowMs - Clock
 * @example
 * const _ = true;
 */
export function StationDrilldownKeyGrid({
  metarTac,
  observedAt,
  nowMs,
}: {
  metarTac: string | undefined;
  observedAt: string | undefined;
  nowMs: number;
}) {
  const stale = observationAgeText(observedAt, nowMs).stale;
  return (
    <dl
      className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4"
      data-testid="live-map-station-keygrid"
    >
      {stationKeyCells(metarTac, observedAt, nowMs).map((cell) => (
        <div key={cell.id} className="min-w-0">
          <dt className="text-[10px] font-semibold tracking-wide text-gray-400 uppercase">
            {cell.label}
          </dt>
          <dd
            className={`truncate ${cell.id === 'obs' && stale ? 'font-bold text-red-600' : 'text-gray-900'}`}
            title={cell.value}
            data-testid={`live-map-station-key-${cell.id}`}
          >
            {cell.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Chip row: SPECI count, TREND vs TAF, slot counts when health data is present.
 *
 * @param props.speciCount - SPECI rows since the newest METAR
 * @param props.trend - TREND / outlook presence and agreement
 * @param props.slots - METAR availability numbers from Station health
 * @example
 * const _ = true;
 */
export function StationDrilldownChips({
  speciCount,
  trend,
  slots,
}: {
  speciCount: number;
  trend: { metarTrend: string | null; tafOutlook: string | null; differs: boolean };
  slots: StationSlotCounts;
}) {
  const chips: Array<{ id: string; text: string; tone: string }> = [];
  if (speciCount > 0) {
    chips.push({
      id: 'speci',
      text: `SPECI ×${speciCount}`,
      tone: 'bg-amber-100 text-amber-900',
    });
  }
  if (trend.metarTrend && trend.tafOutlook) {
    chips.push(
      trend.differs
        ? {
            id: 'trend',
            text: LIVE_MAP_CHIP_TREND_DIFFERS,
            tone: 'bg-sky-100 text-sky-900',
          }
        : {
            id: 'trend',
            text: LIVE_MAP_CHIP_TREND_AGREES,
            tone: 'bg-gray-100 text-gray-700',
          },
    );
  }
  const slotText = slotChipText(slots);
  if (slotText) {
    chips.push({ id: 'slots', text: slotText, tone: 'bg-gray-100 text-gray-700' });
  }
  if (chips.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="live-map-station-chips">
      {chips.map((chip) => (
        <span
          key={chip.id}
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${chip.tone}`}
          data-testid={`live-map-station-chip-${chip.id}`}
        >
          {chip.text}
        </span>
      ))}
    </div>
  );
}

/**
 * Action row: Decode, Send to Convert, Station health, Close.
 *
 * @param props.metarTac - Newest METAR text the actions act on
 * @param props.onDecode - Opens the decoder on the METAR
 * @param props.onLoad - Send TAC to Convert
 * @param props.onOpenStationHealth - Navigate to Station health
 * @param props.onClose - Close the card
 * @param props.icao - Station id
 * @example
 * const _ = true;
 */
export function StationDrilldownActions({
  metarTac,
  icao,
  onDecode,
  onLoad,
  onOpenStationHealth,
  onClose,
}: {
  metarTac: string | undefined;
  icao: string;
  onDecode: () => void;
  onLoad?: (tac: string) => void;
  onOpenStationHealth?: (icao: string) => void;
  onClose?: () => void;
}) {
  const button =
    'rounded-md px-2.5 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 dark:border-gray-800"
      data-testid="live-map-station-actions"
    >
      <button
        type="button"
        className={`${button} bg-gray-900 text-white hover:bg-gray-800`}
        disabled={!metarTac}
        data-testid="live-map-station-action-decode"
        onClick={(event) => {
          event.stopPropagation();
          onDecode();
        }}
      >
        {LIVE_MAP_DRILL_DECODE}
      </button>
      <button
        type="button"
        className={`${button} border border-gray-200 bg-white text-gray-900 hover:border-gray-300`}
        disabled={!metarTac}
        data-testid="live-map-station-action-send"
        onClick={(event) => {
          event.stopPropagation();
          onLoad?.(metarTac as string);
        }}
      >
        {LIVE_MAP_SEND_TO_CONVERTER}
      </button>
      {onOpenStationHealth ? (
        <button
          type="button"
          className={`${button} text-sky-700 underline`}
          data-testid="live-map-station-action-health"
          onClick={(event) => {
            event.stopPropagation();
            onOpenStationHealth(icao);
          }}
        >
          {LIVE_MAP_DRILL_OPEN_HEALTH} ↗
        </button>
      ) : null}
      {onClose ? (
        <button
          type="button"
          className={`${button} ml-auto text-gray-600 underline`}
          data-testid="live-map-station-action-close"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          {LIVE_MAP_DRILL_CLOSE}
        </button>
      ) : null}
    </div>
  );
}
