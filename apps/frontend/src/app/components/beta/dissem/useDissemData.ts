/**
 * Load everything the signed-in Dissemination page needs at once: status,
 * station defaults, address book, drafts and the operator's converted
 * reports from History.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useCallback, useEffect, useState } from 'react';

import {
  getDissemStatus,
  listContacts,
  listDissemSessions,
  listDrafts,
  listStationDefaults,
  listWis2Topics,
  type Contact,
  type DissemStatus,
  type DraftSummary,
  type StationDefault,
} from '@/utils/disseminationApi';
import { describeError, type ErrorView } from '@/utils/disseminationForms';
import { reportsFromSessions, type PickReport } from '@/utils/disseminationReports';

/**
 * Data of the signed-in page.
 * @example
 * const _ = true;
 */
export interface DissemData {
  /** Sending status and sent log. */
  status: DissemStatus;
  /** Station defaults. */
  defaults: StationDefault[];
  /** Address book. */
  contacts: Contact[];
  /** Drafts. */
  drafts: DraftSummary[];
  /** Converted reports. */
  reports: PickReport[];
  /** Full WIS2 topics from WIS2 setup; empty without a centre-id. */
  topics: string[];
}

/**
 * Load state.
 * @example
 * const _ = true;
 */
export type DissemLoad =
  | { kind: 'loading' }
  | { kind: 'error'; error: ErrorView }
  | { kind: 'ready'; data: DissemData };

/**
 * Load the page data, with a retry.
 *
 * @param token - Bearer token
 * @returns Load state and a retry function
 * @example
 * const _ = true;
 */
export function useDissemData(token: string): { load: DissemLoad; retry: () => void } {
  const [load, setLoad] = useState<DissemLoad>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      getDissemStatus(token, signal),
      listStationDefaults(token, signal),
      listContacts(token, signal),
      listDrafts(token, signal),
      listDissemSessions(token, signal),
      listWis2Topics(token, signal),
    ])
      .then(([status, defaults, contacts, drafts, sessions, topics]) => {
        if (!signal.aborted) {
          const reports = reportsFromSessions(sessions.items);
          setLoad({
            kind: 'ready',
            data: { status, defaults, contacts, drafts, reports, topics },
          });
        }
      })
      .catch((error: unknown) => {
        if (!signal.aborted) {
          setLoad({ kind: 'error', error: describeError(error) });
        }
      });
    return () => controller.abort();
  }, [token, attempt]);
  const retry = useCallback(() => {
    setLoad({ kind: 'loading' });
    setAttempt((value) => value + 1);
  }, []);
  return { load, retry };
}
