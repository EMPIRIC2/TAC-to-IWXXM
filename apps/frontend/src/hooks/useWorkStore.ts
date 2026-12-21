/**
 * React view of the tab's report store.
 * [Corpus: fr FR-085 FR-087]
 */
import { useSyncExternalStore } from 'react';

import { getWorkState, subscribeWork, type WorkState } from '@/utils/workStore';

/**
 * Current report store snapshot; re-renders on change.
 * @example
 * // const { reports } = useWorkStore();
 */
export function useWorkStore(): WorkState {
  return useSyncExternalStore(subscribeWork, getWorkState, getWorkState);
}
