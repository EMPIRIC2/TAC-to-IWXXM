/**
 * Station health search box: ICAO-list vs free-text routing and typeahead hook.
 * [Corpus: product §F39] [Corpus: api §Station health]
 */

import { useEffect, useState } from 'react';
import {
  fetchStationHealthStationSearch,
  type StationHealthStationSearchItem,
} from './stationHealthApi';

/** Debounce for the typeahead request. */
export const STATION_HEALTH_SEARCH_DEBOUNCE_MS = 250;

const ICAO_TOKEN = /^[A-Z0-9]{2,4}\*?$/;

/**
 * Query params derived from the search box.
 * @example
 * const _ = true;
 */
export interface StationHealthSearchFilter {
  icao?: string;
  q?: string;
}

/**
 * Map the search box value to the list route `icao` or `q` parameter.
 *
 * A value is an ICAO list when it holds a comma, a `*`, or only 2-4 character
 * tokens. Anything else is a free-text name search.
 *
 * @param value - Raw search box text
 * @returns Empty object, `{ icao }` or `{ q }`
 * @example
 * const _ = true;
 */
export function classifyStationSearch(value: string): StationHealthSearchFilter {
  const trimmed = value.trim();
  if (!trimmed) {
    return {};
  }
  const tokens = trimmed
    .toUpperCase()
    .split(/[,\s]+/)
    .filter((token) => token.length > 0);
  const listLike = tokens.every((token) => ICAO_TOKEN.test(token));
  if (listLike) {
    return { icao: tokens.slice(0, 50).join(',') };
  }
  return { q: trimmed.slice(0, 32) };
}

/**
 * Debounced typeahead suggestions for the station search box.
 *
 * Requests run 250 ms after the last keystroke. Values that already name an
 * ICAO list (comma or `*`) skip the request. Failures clear the list.
 *
 * @param value - Current search box text
 * @param enabled - False when the box is not focused or a station is picked
 * @returns Suggestion rows for the current text
 * @example
 * const _ = true;
 */
export function useStationHealthSuggestions(
  value: string,
  enabled: boolean,
): StationHealthStationSearchItem[] {
  const [rows, setRows] = useState<StationHealthStationSearchItem[]>([]);

  /* eslint-disable react-hooks/set-state-in-effect -- debounced typeahead fetch */
  useEffect(() => {
    const text = value.trim();
    if (!enabled || text.length === 0 || /[,*]/.test(text)) {
      setRows([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchStationHealthStationSearch(text, { limit: 8, signal: controller.signal })
        .then((body) => {
          if (!controller.signal.aborted) {
            setRows(body.stations ?? []);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRows([]);
          }
        });
    }, STATION_HEALTH_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, enabled]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return rows;
}
