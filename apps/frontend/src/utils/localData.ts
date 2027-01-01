/**
 * "Your data" actions: export history and settings, and clear what this
 * browser stores. [Corpus: fr FR-098 FR-099]
 */

import { readAppPreferences } from './appPreferences';
import { SESSION_MARK_KEY, SESSION_ONLY_KEY } from './keepSignedIn';
import { readDisplayPreferences } from './displayPreferences';
import {
  clearLocalWorkSessions,
  exportLocalWorkSessions,
} from './localWorkSessionStore';
import { listWorkSessions } from './workSessionApi';

/** Key prefixes that belong to this app. The session of Supabase has another. */
const APP_KEY_PATTERN = /^(tac[-_.]|metar_|theme$)/;

/** Most synced reports read for one export. */
const MAX_SYNCED_PAGES = 50;

/**
 * Everything the export file holds.
 * @example
 * const _ = true;
 */
export interface DataExport {
  schema: 'tac-to-iwxxm-export-v1';
  exported_at: string;
  local_history: unknown;
  synced_history: unknown[];
  settings: Record<string, unknown>;
}

/**
 * All synced reports of the signed-in operator, page by page.
 */
async function syncedHistory(accessToken: string): Promise<unknown[]> {
  const items: unknown[] = [];
  for (let page = 1; page <= MAX_SYNCED_PAGES; page += 1) {
    const response = await listWorkSessions(accessToken, {
      page,
      limit: 100,
      include_deleted: true,
    });
    items.push(...response.items);
    if (items.length >= response.total || response.items.length === 0) {
      break;
    }
  }
  return items;
}

/**
 * Build the export: history in this browser, synced history when signed
 * in, and every setting.
 *
 * @param accessToken - Bearer token, or undefined for a guest
 * @returns The export document
 * @example
 * const _ = true;
 */
export async function buildDataExport(accessToken?: string): Promise<DataExport> {
  let local: unknown = null;
  try {
    local = await exportLocalWorkSessions();
  } catch {
    local = null;
  }
  return {
    schema: 'tac-to-iwxxm-export-v1',
    exported_at: new Date().toISOString(),
    local_history: local,
    synced_history: accessToken ? await syncedHistory(accessToken) : [],
    settings: {
      display: readDisplayPreferences(),
      app: readAppPreferences(),
    },
  };
}

/**
 * Remove this app's keys from browser storage, except sign-in, then the
 * history in this browser.
 *
 * @returns Number of storage keys removed
 * @example
 * const _ = true;
 */
export async function clearLocalData(): Promise<number> {
  let removed = 0;
  try {
    // "Keep me signed in" off must stay off.
    const keys = Object.keys(localStorage).filter(
      (key) => APP_KEY_PATTERN.test(key) && key !== SESSION_ONLY_KEY,
    );
    for (const key of keys) {
      localStorage.removeItem(key);
      removed += 1;
    }
    const mark = sessionStorage.getItem(SESSION_MARK_KEY);
    sessionStorage.clear();
    if (mark !== null) {
      sessionStorage.setItem(SESSION_MARK_KEY, mark);
    }
  } catch {
    // Storage blocked: nothing is stored, so nothing to remove.
  }
  try {
    await clearLocalWorkSessions();
  } catch {
    // No IndexedDB in this browser.
  }
  return removed;
}
