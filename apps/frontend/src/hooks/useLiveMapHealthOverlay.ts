/**
 * Health overlay state for the live map (F37 / F39). [Corpus: product §F37]
 *
 * When the operator turns the overlay on, grades for the stations in view
 * are fetched in chunks of 50 ICAOs and re-fetched when the station set
 * changes.
 */
/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useMemo, useState } from 'react';
import {
  chunkIcaos,
  fetchHealthOverlay,
  type LiveMapHealthEntry,
} from '@/utils/liveMapHealthGrade';

/**
 * Overlay fetch state.
 * @example
 * const _ = true;
 */
export type LiveMapHealthOverlayState = {
  /** Entries keyed by ICAO; undefined while the overlay is off or loading for the first time. */
  entries: Map<string, LiveMapHealthEntry> | undefined;
  loading: boolean;
  error: boolean;
};

/**
 * Fetch health grades for the visible stations while the overlay is on.
 *
 * @param enabled - Overlay checkbox state
 * @param icaos - Station ids in view
 * @returns Entries, loading and error flags
 * @example
 * const _ = true;
 */
export function useLiveMapHealthOverlay(
  enabled: boolean,
  icaos: readonly string[],
): LiveMapHealthOverlayState {
  const key = useMemo(() => chunkIcaos(icaos).flat().join(','), [icaos]);
  const [entries, setEntries] = useState<Map<string, LiveMapHealthEntry> | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || !key) {
      // Overlay on with no stations: an empty map. Overlay off: no entries.
      const idle = enabled ? new Map<string, LiveMapHealthEntry>() : undefined;
      setEntries(idle);
      setLoading(false);
      setError(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetchHealthOverlay(key.split(','), controller.signal)
      .then((next) => {
        setEntries(next);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          return;
        }
        setError(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, key]);

  return { entries, loading, error };
}
