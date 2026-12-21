/**
 * Let only one save run at a time. React state changes only after the
 * click handler ends, so a `busy` flag in state cannot stop two or three
 * clicks in the same tick from sending two or three requests. A ref can.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useCallback, useRef } from 'react';

/**
 * Wrap async work so a second call while the first runs does nothing.
 *
 * @returns `once(work)`: runs `work` unless a call is still running
 * @example
 * const _ = true;
 */
export function useSingleFlight(): (work: () => Promise<void>) => Promise<void> {
  const running = useRef(false);
  return useCallback(async (work: () => Promise<void>) => {
    if (running.current) {
      return;
    }
    running.current = true;
    try {
      await work();
    } finally {
      running.current = false;
    }
  }, []);
}
