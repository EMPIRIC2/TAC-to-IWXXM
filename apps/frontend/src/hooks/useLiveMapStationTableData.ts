/**
 * Rows for the stations table, cards for the warnings strip, and the health
 * overlay state (F37 / F39). [Corpus: product §F37]
 */

/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from 'react';
import type { LivePlace, MapBounds } from '@/models/liveMap';
import { placesInBounds } from '@/utils/liveMapInView';
import {
  activeWarningCards,
  silentStationCards,
  type WarningCard,
} from '@/utils/liveMapActiveWarnings';
import type { LiveMapHealthEntry } from '@/utils/liveMapHealthGrade';
import { clusterByStation } from '@/utils/liveMapStationCluster';
import { buildStationRows, type StationRow } from '@/utils/liveMapStationRows';
import { useLiveMapHealthOverlay } from '@/hooks/useLiveMapHealthOverlay';

/**
 * Table and strip data derived from the visible places.
 * @example
 * const _ = true;
 */
export type LiveMapStationTableData = {
  healthOverlay: boolean;
  setHealthOverlay: (next: boolean) => void;
  healthEntries: Map<string, LiveMapHealthEntry> | undefined;
  healthLoading: boolean;
  healthError: boolean;
  stationRows: StationRow[];
  warningCards: WarningCard[];
};

/**
 * Build table rows and warning cards; fetch grades while the overlay is on.
 *
 * @param visible - Filtered places in view
 * @param refreshTick - Clock that re-evaluates ages and validity
 * @param stationsMode - True in Stations map mode (rows only then)
 * @param bounds - Current map bounds; rows and cards keep to what is in view
 * @returns Rows, cards and overlay state
 * @example
 * const _ = true;
 */
export function useLiveMapStationTableData(
  visible: LivePlace[],
  refreshTick: number,
  stationsMode: boolean,
  bounds: MapBounds | null = null,
): LiveMapStationTableData {
  const [healthOverlay, setHealthOverlay] = useState(false);
  // refreshTick is a clock: ages, "in force" and validity re-evaluate on each tick.
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    setNowMs(Date.now());
  }, [refreshTick]);
  const inView = useMemo(() => placesInBounds(visible, bounds), [visible, bounds]);
  const icaos = useMemo(
    () => clusterByStation(inView).map((cluster) => cluster.stationKey),
    [inView],
  );
  const overlayOn = healthOverlay && stationsMode;
  const overlay = useLiveMapHealthOverlay(overlayOn, icaos);
  const healthEntries = overlayOn ? overlay.entries : undefined;
  const stationRows = useMemo(
    () => (stationsMode ? buildStationRows(inView, nowMs, healthEntries) : []),
    [inView, healthEntries, stationsMode, nowMs],
  );
  const warningCards = useMemo(
    () => [
      ...activeWarningCards(inView, nowMs),
      ...silentStationCards(icaos, healthEntries),
    ],
    [inView, icaos, healthEntries, nowMs],
  );
  return {
    healthOverlay,
    setHealthOverlay,
    healthEntries,
    healthLoading: overlayOn && overlay.loading,
    healthError: overlayOn && overlay.error,
    stationRows,
    warningCards,
  };
}
