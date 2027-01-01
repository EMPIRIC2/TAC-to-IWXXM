/**
 * History list with its actions: move to trash, restore, empty trash,
 * import and export. Works the same for guests and signed-in operators.
 * [Corpus: fr FR-088 FR-089] [Corpus: ui-style §History]
 */
import type { WorkSession } from '@metar/shared';
import { useCallback, useEffect, useState } from 'react';

import type { HistoryBackend } from '@/utils/historyBackend';
import { canPersistWorkHistoryLocal } from '@/utils/privacyPreferences';

/**
 * Load state of the list.
 * @example
 * const status = 'ready';
 */
export type HistoryStatus = 'loading' | 'ready' | 'off' | 'error';

/**
 * What the hook gives a page.
 * @example
 * // const { sessions, status, trash } = useHistory(…);
 */
export interface HistoryState {
  sessions: WorkSession[];
  status: HistoryStatus;
  syncedAt: string | null;
  reload: () => Promise<void>;
  trash: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  emptyTrash: () => Promise<number>;
  importText: (text: string) => Promise<number>;
  exportDoc: HistoryBackend['exportDoc'];
}

/**
 * History for the operator.
 * @param backend - Storage (browser or account)
 * @example
 * // const history = useHistory(historyBackend(undefined));
 */
export function useHistory(backend: HistoryBackend): HistoryState {
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [status, setStatus] = useState<HistoryStatus>('loading');
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  const loaded = useCallback(
    (rows: WorkSession[]) => {
      setSessions(rows);
      setSyncedAt(new Date().toISOString());
      setStatus(backend.signedIn || canPersistWorkHistoryLocal() ? 'ready' : 'off');
    },
    [backend],
  );
  const failed = useCallback(() => {
    setStatus('error');
  }, []);

  const reload = useCallback(
    () => backend.list().then(loaded, failed),
    [backend, loaded, failed],
  );

  useEffect(() => {
    // A late answer of the guest store must not replace the account's list.
    let live = true;
    backend.list().then(
      (rows) => live && loaded(rows),
      () => live && failed(),
    );
    return () => {
      live = false;
    };
  }, [backend, loaded, failed]);

  const replace = useCallback((row: WorkSession) => {
    setSessions((current) => current.map((item) => (item.id === row.id ? row : item)));
  }, []);

  const trash = useCallback(
    async (id: string) => replace(await backend.trash(id)),
    [backend, replace],
  );
  const restore = useCallback(
    async (id: string) => replace(await backend.restore(id)),
    [backend, replace],
  );

  const emptyTrash = useCallback(async () => {
    const purged = await backend.emptyTrash();
    setSessions((current) => current.filter((item) => !item.deleted_at));
    return purged;
  }, [backend]);

  const importText = useCallback(
    async (text: string) => {
      const imported = await backend.importText(text);
      await reload();
      return imported;
    },
    [backend, reload],
  );

  return {
    sessions,
    status,
    syncedAt,
    reload,
    trash,
    restore,
    emptyTrash,
    importText,
    exportDoc: backend.exportDoc,
  };
}
