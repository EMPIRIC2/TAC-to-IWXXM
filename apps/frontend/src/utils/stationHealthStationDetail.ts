/**
 * Station panel data hook: detail windows plus the 30-day METAR availability series.
 * [Corpus: product §F39] [Corpus: api §Station health]
 */

import { useEffect, useState } from 'react';
import {
  fetchStationHealthDetail,
  fetchStationHealthSeries,
  type StationHealthDetailResponse,
  type StationHealthSeriesResponse,
} from './stationHealthApi';
import { STATION_HEALTH_PANEL_ERROR } from './stationHealthCopy';

/**
 * Loaded state for the station panel.
 * @example
 * const _ = true;
 */
export interface StationHealthStationDetailState {
  detail: StationHealthDetailResponse | null;
  series: StationHealthSeriesResponse | null;
  seriesError: boolean;
  loading: boolean;
  error: string | null;
}

const INITIAL: StationHealthStationDetailState = {
  detail: null,
  series: null,
  seriesError: false,
  loading: true,
  error: null,
};

/**
 * Fetch the detail and series payloads for one station. Refetches when `icao` changes.
 *
 * @param icao - Station to load
 * @returns Detail, series and status flags
 * @example
 * const _ = true;
 */
export function useStationHealthStationDetail(
  icao: string,
): StationHealthStationDetailState {
  const [state, setState] = useState<StationHealthStationDetailState>(INITIAL);

  /* eslint-disable react-hooks/set-state-in-effect -- fetch detail + series per station */
  useEffect(() => {
    const controller = new AbortController();
    setState(INITIAL);
    const live = () => !controller.signal.aborted;
    fetchStationHealthDetail(icao, controller.signal)
      .then((detail) => {
        if (live()) {
          setState((prev) => ({ ...prev, detail, loading: false }));
        }
      })
      .catch(() => {
        if (live()) {
          setState((prev) => ({
            ...prev,
            error: STATION_HEALTH_PANEL_ERROR,
            loading: false,
          }));
        }
      });
    fetchStationHealthSeries(icao, {
      metric: 'metar_availability',
      window: '30d',
      bucket: '1d',
      signal: controller.signal,
    })
      .then((series) => {
        if (live()) {
          setState((prev) => ({ ...prev, series }));
        }
      })
      .catch(() => {
        if (live()) {
          setState((prev) => ({ ...prev, seriesError: true }));
        }
      });
    return () => controller.abort();
  }, [icao]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return state;
}
