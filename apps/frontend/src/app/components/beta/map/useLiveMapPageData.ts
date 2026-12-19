/**
 * Data of the Live map page: cached places for the view (existing live-map
 * fetch and one-minute refresh), the page filters, station health scores,
 * and the count of active warnings in view.
 * [Corpus: api §Live map] [Corpus: api §Station health] [Corpus: product §F37]
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import { useLiveWorldMapFetch } from '@/hooks/useLiveWorldMapEffects';
import type { LivePlace, MapBounds } from '@/utils/liveMap';
import { activeWarningCards } from '@/utils/liveMapActiveWarnings';
import {
  filterPagePlaces,
  productsQuery,
  type LmpFilters,
} from '@/utils/liveMapPageFilters';
import { fetchPageHealth } from '@/utils/liveMapPageHealth';
import type { LmpHealth, LmpStation } from '@/utils/liveMapPageMetrics';
import { buildPageStations, newestReportTime } from '@/utils/liveMapPageRows';
import { isStationPointPlace } from '@/utils/liveMapStationCluster';

/**
 * What the page draws.
 * @example
 * const _ = true;
 */
export interface LmpData {
  /** Every loaded place (for the focus fly). */
  places: LivePlace[];
  /** Area places that pass the filters. */
  areas: LivePlace[];
  /** Station places that pass the filters. */
  stationPlaces: LivePlace[];
  /** Stations in view. */
  stations: LmpStation[];
  /** Active warnings in view. */
  warnings: number;
  /** Time of the newest report, `HH:MM`, or empty. */
  dataTime: string;
  /** First load has not finished. */
  loading: boolean;
  /** The live-map API failed. */
  error: boolean;
  /** Load again after an error. */
  retry: () => void;
  /** State of the station health scores. */
  metrics: LmpMetricsState;
  /** Load the station health scores again. */
  retryMetrics: () => void;
}

/**
 * State of the station health scores: no stations, loading, loaded, failed.
 * @example
 * const _ = true;
 */
export type LmpMetricsState = 'idle' | 'loading' | 'ready' | 'error';

/** Answer of one health load. */
interface HealthLoad {
  /** Codes and retry count the answer is for. */
  key: string;
  /** Scores by code. */
  health: ReadonlyMap<string, LmpHealth>;
  /** Whether the load failed. */
  failed: boolean;
}

/** What {@link useHealth} returns. */
interface HealthResult {
  /** Scores by code; empty while loading or after an error. */
  health: ReadonlyMap<string, LmpHealth>;
  /** Load state. */
  state: LmpMetricsState;
  /** Load again. */
  retry: () => void;
}

const NO_PLACES: LivePlace[] = [];
const NO_HEALTH: ReadonlyMap<string, LmpHealth> = new Map();

/**
 * Load station health scores for a list of codes.
 *
 * @param codesKey - Comma list of ICAO codes
 * @returns Scores, load state and retry
 */
function useHealth(codesKey: string): HealthResult {
  const [tries, setTries] = useState(0);
  const [load, setLoad] = useState<HealthLoad | null>(null);
  const key = `${codesKey}#${tries}`;
  useEffect(() => {
    if (!codesKey) {
      return undefined;
    }
    const controller = new AbortController();
    fetchPageHealth(codesKey.split(','), controller.signal)
      .then((health) => setLoad({ key, health, failed: false }))
      // An answer for an older key is ignored below, so an abort needs no check.
      .catch(() => setLoad({ key, health: NO_HEALTH, failed: true }));
    return () => controller.abort();
  }, [codesKey, key]);
  const retry = useCallback(() => setTries((n) => n + 1), []);
  if (!codesKey) {
    return { health: NO_HEALTH, state: 'idle', retry };
  }
  if (load?.key !== key) {
    return { health: NO_HEALTH, state: 'loading', retry };
  }
  return { health: load.health, state: load.failed ? 'error' : 'ready', retry };
}

/**
 * Load and filter the page data.
 *
 * @param filters - Page filters
 * @param bounds - Map bounds, or null before the map is drawn
 * @returns Page data
 * @example
 * const _ = true;
 */
export function useLiveMapPageData(
  filters: LmpFilters,
  bounds: MapBounds | null,
): LmpData {
  const [places, setPlaces] = useState<LivePlace[]>([]);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'loading' | 'ready' | 'refreshing'>('loading');
  const [refreshTick, setRefreshTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  // The clock is read again each time the places arrive or the refresh ticks.
  const sinkPlaces = useCallback<Dispatch<SetStateAction<LivePlace[]>>>((next) => {
    setNowMs(Date.now());
    setPlaces(next);
  }, []);
  const sinkTick = useCallback<Dispatch<SetStateAction<number>>>((next) => {
    setNowMs(Date.now());
    setRefreshTick(next);
  }, []);
  const products = productsQuery(filters);
  useLiveWorldMapFetch(bounds, products, refreshTick, {
    setPlaces: sinkPlaces,
    setError,
    setPhase,
    setRefreshTick: sinkTick,
  });
  const retry = useCallback(() => {
    setError('');
    setPhase('loading');
    sinkTick((tick) => tick + 1);
  }, [sinkTick]);
  const loaded = products ? places : NO_PLACES;
  const visible = useMemo(
    () => filterPagePlaces(loaded, filters, nowMs),
    [loaded, filters, nowMs],
  );
  const stationPlaces = useMemo(() => visible.filter(isStationPointPlace), [visible]);
  const areas = useMemo(
    () => visible.filter((place) => !isStationPointPlace(place)),
    [visible],
  );
  const codesKey = [...new Set(stationPlaces.map((place) => place.place_key))]
    .sort()
    .join(',');
  const { health, state: metrics, retry: retryMetrics } = useHealth(codesKey);
  const stations = useMemo(
    () => buildPageStations(stationPlaces, health, nowMs),
    [stationPlaces, health, nowMs],
  );
  return {
    places: loaded,
    areas,
    stationPlaces,
    stations,
    warnings: activeWarningCards(visible, nowMs).length,
    dataTime: newestReportTime(visible),
    loading: Boolean(products) && phase === 'loading' && !error,
    error: Boolean(error),
    retry,
    metrics,
    retryMetrics,
  };
}
