/**
 * History storage: the browser store for guests and the account for
 * signed-in operators, with one shape for list, save, trash, restore,
 * empty trash, export and import.
 * [Corpus: fr FR-088 FR-089] [Corpus: api §Work sessions]
 */
import type { WorkSession, WorkSessionUpsertPayload } from '@metar/shared';

import type { WorkReport } from '@/models/workReport';
import { cleanSessions } from './historyImport';
import {
  EXPORT_SCHEMA_ID,
  createLocalWorkSession,
  deleteLocalWorkSession,
  exportLocalWorkSessions,
  importLocalWorkSessions,
  listLocalWorkSessions,
  purgeExpiredLocalTrash,
  purgeLocalTrash,
  restoreLocalWorkSession,
  updateLocalWorkSession,
  type LocalWorkSessionExportV1,
} from './localWorkSessionStore';
import {
  createWorkSession,
  deleteWorkSession,
  emptyWorkSessionTrash,
  exportWorkSessions,
  importWorkSessions,
  listWorkSessions,
  restoreWorkSession,
  updateWorkSession,
} from './workSessionApi';

/** Largest history file the page reads. */
export const MAX_HISTORY_FILE_BYTES = 5 * 1024 * 1024;
/** Most sessions one list call reads from the account. */
const SERVER_PAGE = 100;
const SERVER_MAX_PAGES = 20;

/**
 * One storage for History.
 * @example
 * // const sessions = await backend.list();
 */
export interface HistoryBackend {
  /** True for the account, false for this browser. */
  readonly signedIn: boolean;
  /** Every session, trash included. */
  list: () => Promise<WorkSession[]>;
  /** Create (no id) or update a session. */
  save: (
    payload: WorkSessionUpsertPayload,
    sessionId: string | null,
  ) => Promise<WorkSession>;
  /** Move a session to the trash. */
  trash: (sessionId: string) => Promise<WorkSession>;
  /** Take a session out of the trash. */
  restore: (sessionId: string) => Promise<WorkSession>;
  /** Delete every trashed session for good; returns how many. */
  emptyTrash: () => Promise<number>;
  /** History file of every session. */
  exportDoc: () => Promise<LocalWorkSessionExportV1>;
  /** Add the sessions of a history file; returns how many. */
  importText: (text: string) => Promise<number>;
}

/**
 * History file problem the page explains to the operator.
 * @example
 * // throw new HistoryFileError('not-json');
 */
export class HistoryFileError extends Error {
  readonly reason: 'not-json' | 'too-large';

  /**
   * File refused before import.
   * @param reason - Why the file was refused
   */
  constructor(reason: 'not-json' | 'too-large') {
    super(reason);
    this.name = 'HistoryFileError';
    this.reason = reason;
  }
}

/**
 * Parse a history file and check its shape.
 * @param text - File text
 * @example
 * // parseHistoryFile('{"schema":"tac-work-sessions-export-v1","sessions":[]}');
 */
export function parseHistoryFile(text: string): LocalWorkSessionExportV1 {
  if (new Blob([text]).size > MAX_HISTORY_FILE_BYTES) {
    throw new HistoryFileError('too-large');
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new HistoryFileError('not-json');
  }
  const shaped = doc as {
    schema?: unknown;
    exported_at?: unknown;
    sessions?: unknown;
  } | null;
  const raw = shaped?.sessions;
  if (shaped?.schema !== EXPORT_SCHEMA_ID || !Array.isArray(raw)) {
    throw new HistoryFileError('not-json');
  }
  const now = new Date().toISOString();
  const sessions = cleanSessions(raw, now);
  if (raw.length > 0 && sessions.length === 0) {
    throw new HistoryFileError('not-json');
  }
  return {
    schema: EXPORT_SCHEMA_ID,
    exported_at: typeof shaped.exported_at === 'string' ? shaped.exported_at : now,
    sessions,
  };
}

/** History in this browser. */
const localBackend: HistoryBackend = {
  signedIn: false,
  list: async () => {
    await purgeExpiredLocalTrash();
    return (await listLocalWorkSessions({ include_deleted: true, limit: 10_000 }))
      .items;
  },
  save: (payload, sessionId) =>
    sessionId
      ? updateLocalWorkSession(sessionId, payload)
      : createLocalWorkSession(payload),
  trash: deleteLocalWorkSession,
  restore: restoreLocalWorkSession,
  emptyTrash: () => purgeLocalTrash(),
  exportDoc: exportLocalWorkSessions,
  importText: async (text) => {
    const doc = parseHistoryFile(text);
    const fresh = doc.sessions.map((session) => ({
      ...session,
      id: crypto.randomUUID(),
      status: session.status === 'wip' ? ('draft' as const) : session.status,
    }));
    return (await importLocalWorkSessions({ ...doc, sessions: fresh })).imported;
  },
};

/**
 * History in the signed-in operator's account.
 * @param token - Bearer JWT
 * @example
 * serverBackend('jwt');
 */
function serverBackend(token: string): HistoryBackend {
  return {
    signedIn: true,
    list: async () => {
      const items: WorkSession[] = [];
      for (let page = 1; page <= SERVER_MAX_PAGES; page += 1) {
        const batch = await listWorkSessions(token, {
          include_deleted: true,
          page,
          limit: SERVER_PAGE,
        });
        items.push(...batch.items);
        if (items.length >= batch.total || batch.items.length === 0) {
          break;
        }
      }
      return items;
    },
    save: (payload, sessionId) =>
      sessionId
        ? updateWorkSession(token, sessionId, payload)
        : createWorkSession(token, payload),
    trash: (sessionId) => deleteWorkSession(token, sessionId),
    restore: (sessionId) => restoreWorkSession(token, sessionId),
    emptyTrash: () => emptyWorkSessionTrash(token),
    exportDoc: () => exportWorkSessions(token),
    importText: async (text) => {
      return importWorkSessions(token, JSON.stringify(parseHistoryFile(text)));
    },
  };
}

/**
 * History storage for the operator: the account when signed in, else this browser.
 * @param token - Bearer JWT, or empty for a guest
 * @example
 * // historyBackend(undefined).signedIn; // false
 */
export function historyBackend(token: string | undefined): HistoryBackend {
  return token ? serverBackend(token) : localBackend;
}

/** Work-session products (the API stores lower case). */
const SESSION_PRODUCTS = new Set([
  'airmet',
  'metar',
  'sigmet',
  'speci',
  'taf',
  'vaa',
  'tca',
  'swxa',
]);

/**
 * Session product for a report type; VONA and unknown types keep the TAC as SIGMET-like text.
 * @example
 * // sessionProduct('TAF'); // 'taf'
 */
export function sessionProduct(product: string): WorkSessionUpsertPayload['product'] {
  const lower = product.toLowerCase();
  return (
    SESSION_PRODUCTS.has(lower) ? lower : 'sigmet'
  ) as WorkSessionUpsertPayload['product'];
}

/**
 * Short title: the station or region and the report type.
 * @example
 * // sessionTitle('METAR TTPP 111800Z=', 'METAR'); // 'METAR TTPP'
 */
export function sessionTitle(tac: string, product: string): string {
  const station = stationOf(tac);
  return station ? `${product} ${station}` : product;
}

const STATION_RE =
  /\b(?:METAR|SPECI|TAF)\s+(?:(?:COR|AMD|AUTO|NIL|CNL)\s+)*([A-Z]{4})\b/;
const REGION_RE = /^([A-Z]{4})\s+(?:SIGMET|AIRMET)\b/m;

/**
 * Station or FIR of a report, or an empty string.
 * @example
 * // stationOf('METAR TTPP 111800Z='); // 'TTPP'
 */
export function stationOf(tac: string): string {
  const upper = tac.toUpperCase();
  return STATION_RE.exec(upper)?.[1] ?? REGION_RE.exec(upper)?.[1] ?? '';
}

/**
 * Session fields for an editor draft that is not converted yet.
 * @example
 * // draftPayload('METAR TTPP', 'METAR');
 */
export function draftPayload(tac: string, product: string): WorkSessionUpsertPayload {
  return {
    product: sessionProduct(product),
    status: 'draft',
    title: sessionTitle(tac, product),
    manual_tac: tac,
  };
}

/**
 * Session fields for a converted or failed report.
 * @example
 * // reportPayload(report);
 */
export function reportPayload(report: WorkReport): WorkSessionUpsertPayload {
  const failed = report.outcome === 'failed';
  return {
    product: sessionProduct(report.product),
    status: failed ? 'failed' : 'finished',
    title: sessionTitle(report.tac, report.product),
    manual_tac: report.tac,
    converted_results: report.xml
      ? [
          {
            name: `${report.outputName}.xml`,
            content: report.xml,
            tac_input: report.tac,
          },
        ]
      : [],
    errors: report.failure ? [report.failure] : [],
    issues: [
      ...(report.stop ? [{ ...report.stop, level: 'error', stop: true }] : []),
      ...report.notes.map((note) => ({ ...note })),
    ],
    conversion_params: { product: report.product, validation: report.validation.state },
  };
}
