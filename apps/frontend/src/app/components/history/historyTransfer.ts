/**
 * History import and export from the page: read the picked file, save the
 * export as JSON, and say what went wrong in plain words.
 * [Corpus: fr FR-088] [Corpus: api §Work sessions §export §import]
 */
import { downloadBlob } from '@/utils/api';
import { HistoryFileError, MAX_HISTORY_FILE_BYTES } from '@/utils/historyBackend';
import type { LocalWorkSessionExportV1 } from '@/utils/localWorkSessionStore';
import { WORK_COPY } from '@/utils/workPagesCopy';

/**
 * Plain message for an import that failed.
 * @example
 * // importErrorMessage(new HistoryFileError('not-json'));
 */
export function importErrorMessage(error: unknown): string {
  if (error instanceof HistoryFileError) {
    return error.reason === 'too-large'
      ? WORK_COPY.importTooLarge
      : WORK_COPY.importNotJson;
  }
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return WORK_COPY.storageFull;
  }
  if (error instanceof Error && error.message.startsWith('Not a history file')) {
    return WORK_COPY.importNotJson;
  }
  return WORK_COPY.importFailed;
}

/**
 * Text of a picked history file; refuses files over 5 MB before reading.
 * @example
 * // await readHistoryFile(file);
 */
export async function readHistoryFile(file: File): Promise<string> {
  if (file.size > MAX_HISTORY_FILE_BYTES) {
    throw new HistoryFileError('too-large');
  }
  return file.text();
}

/**
 * Save a history export as `tac-history-YYYYMMDD.json`.
 * @example
 * // saveHistoryExport(doc);
 */
export function saveHistoryExport(
  doc: LocalWorkSessionExportV1,
  now: Date = new Date(),
): void {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  downloadBlob(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
    `tac-history-${stamp}.json`,
  );
}
