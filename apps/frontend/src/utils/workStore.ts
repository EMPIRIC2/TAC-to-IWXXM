/**
 * Reports of this browser tab, shared by Convert, Results and the Files
 * list. Kept in session storage so a reload keeps them; History keeps the
 * long-term copy.
 * [Corpus: fr FR-085 FR-087] [Corpus: ui-style §Convert §Results]
 */
import type { WorkSession } from '@metar/shared';

import type { ConvertOptions, EntryMode, WorkReport } from '@/models/workReport';
import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';
import { fromBulletin } from './reportList';
import { cleanOptions, cleanPlace, isWorkReport } from './workStoreShape';

/** Session storage key. */
export const WORK_STORE_KEY = 'tac-to-iwxxm.work-reports.v1';
/** Most reports kept in the Files list. */
export const MAX_SESSION_REPORTS = 200;

/**
 * Snapshot of the store.
 * @example
 * const state = { reports: [], activeId: null, draft: '', draftSessionId: null };
 */
export interface WorkState {
  reports: WorkReport[];
  activeId: string | null;
  draft: string;
  options: ConvertOptions;
  /** History session id of the draft in the editor. */
  draftSessionId: string | null;
  entryMode: EntryMode;
  /** Report in use when the text has several. */
  reportIndex: number;
  /** Last result of each report of the text, by place. */
  runIds: (string | null)[];
}

const EMPTY: WorkState = {
  reports: [],
  activeId: null,
  draft: '',
  options: DEFAULT_CONVERT_OPTIONS,
  draftSessionId: null,
  entryMode: 'text',
  reportIndex: 0,
  runIds: [],
};

/**
 * Read the stored snapshot; a missing or broken value gives an empty store.
 * @example
 * // readStored();
 */
export function readStored(): WorkState {
  try {
    const raw = sessionStorage.getItem(WORK_STORE_KEY);
    if (!raw) {
      return EMPTY;
    }
    const parsed = (JSON.parse(raw) ?? {}) as Record<string, unknown>;
    const reports = Array.isArray(parsed.reports)
      ? parsed.reports.filter(isWorkReport)
      : [];
    const activeId = reports.some((report) => report.id === parsed.activeId)
      ? (parsed.activeId as string)
      : null;
    return {
      reports,
      activeId,
      draft: typeof parsed.draft === 'string' ? parsed.draft : '',
      options: cleanOptions(parsed.options),
      draftSessionId:
        typeof parsed.draftSessionId === 'string' ? parsed.draftSessionId : null,
      ...cleanPlace(parsed),
    };
  } catch {
    return EMPTY;
  }
}

let state: WorkState = readStored();
const listeners = new Set<() => void>();

/** Write the snapshot; a full or blocked storage keeps the in-memory copy. */
function persist(): void {
  try {
    sessionStorage.setItem(WORK_STORE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the tab keeps working from memory.
  }
}

/**
 * Replace part of the state and tell subscribers.
 * @example
 * // setWorkState({ draft: 'METAR' });
 */
export function setWorkState(patch: Partial<WorkState>): void {
  state = { ...state, ...patch };
  persist();
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Current snapshot.
 * @example
 * // getWorkState().reports;
 */
export function getWorkState(): WorkState {
  return state;
}

/**
 * Listen for changes; returns the unsubscribe function.
 * @example
 * // const off = subscribeWork(() => {}); off();
 */
export function subscribeWork(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Put a History item in the editor and clear the result. The text is in
 * History already: only an edit saves it, and a draft stays the same item.
 * @example
 * // openWorkSession(session);
 */
export function openWorkSession(session: WorkSession): void {
  setWorkState({
    activeId: null,
    draft: fromBulletin(session.manual_tac),
    draftSessionId: session.status === 'draft' ? session.id : null,
    runIds: [],
    reportIndex: 0,
  });
}

/**
 * Add or replace a report and make it the active one.
 * @example
 * // putReport(report);
 */
export function putReport(report: WorkReport): void {
  const others = state.reports.filter((item) => item.id !== report.id);
  setWorkState({
    reports: [report, ...others].slice(0, MAX_SESSION_REPORTS),
    activeId: report.id,
  });
}

/**
 * Add the result of one report of the text and remember its place.
 * @param report - Result
 * @param index - Place of the report in the text
 * @example
 * // putResult(report, 0);
 */
export function putResult(report: WorkReport, index: number): void {
  const { runIds } = state;
  const length = Math.max(runIds.length, index + 1);
  putReport(report);
  setWorkState({
    runIds: Array.from({ length }, (_, place) =>
      place === index ? report.id : (runIds[place] ?? null),
    ),
  });
}

/**
 * Change one report in place.
 * @example
 * // patchReport('r1', { sessionId: 's1' });
 */
export function patchReport(id: string, patch: Partial<WorkReport>): void {
  setWorkState({
    reports: state.reports.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    ),
  });
}

/**
 * Remove a report from the Files list.
 * @example
 * // removeReport('r1');
 */
export function removeReport(id: string): void {
  const reports = state.reports.filter((item) => item.id !== id);
  const activeId = state.activeId === id ? (reports[0]?.id ?? null) : state.activeId;
  setWorkState({ reports, activeId });
}

/**
 * Active report, or null.
 * @example
 * // activeReport(getWorkState());
 */
export function activeReport(snapshot: WorkState): WorkReport | null {
  return snapshot.reports.find((item) => item.id === snapshot.activeId) ?? null;
}

/**
 * Reset to an empty store (tests and sign-out).
 * @example
 * // resetWorkStore();
 */
export function resetWorkStore(): void {
  state = EMPTY;
  persist();
  for (const listener of listeners) {
    listener();
  }
}
