/**
 * The report in the Convert editor: text, options, examples, New TAC,
 * file upload, and a draft saved to History as the operator types.
 * [Corpus: fr FR-085 FR-086 FR-088] [Corpus: ui-style §Convert]
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ConvertOptions, WorkReport } from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { CONVERT_EXAMPLES } from '@/utils/convertExamples';
import { productOfXml, readReportFile, UploadError } from '@/utils/convertUpload';
import { draftPayload, type HistoryBackend } from '@/utils/historyBackend';
import { fromBulletin, typeOf } from '@/utils/reportList';
import type { TacProduct } from '@/utils/tacProduct';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { getWorkState, putResult, setWorkState } from '@/utils/workStore';
import { newReportId } from './useConvertRun';
import { useWorkStore } from './useWorkStore';

/** Wait after the last key before the draft is saved. */
export const DRAFT_SAVE_DELAY_MS = 1200;

/**
 * What the draft hook gives the page.
 * @example
 * // const { text, setText, reset } = useConvertDraft(…);
 */
export interface ConvertDraft {
  text: string;
  options: ConvertOptions;
  uploadError: string | null;
  setText: (text: string) => void;
  setOptions: (patch: Partial<ConvertOptions>) => void;
  pickExample: (type: TacProduct) => void;
  reset: () => void;
  /** Put a report in the editor and clear the result. */
  load: (text: string) => void;
  upload: (file: File) => Promise<void>;
  /** Drop a draft save that has not run yet (before a convert). */
  cancelPendingSave: () => void;
  /** Save the draft at once. */
  saveNow: () => Promise<void>;
}

/**
 * Editor state for the Convert page.
 * @param backend - History storage for the operator
 * @example
 * // const draft = useConvertDraft(historyBackend(undefined));
 */
export function useConvertDraft(backend: HistoryBackend): ConvertDraft {
  const { draft: text, options } = useWorkStore();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveDraft = useCallback(
    async (value: string) => {
      const product = typeOf(value, getWorkState().options.product);
      try {
        const saved = await backend.save(
          draftPayload(value, product),
          getWorkState().draftSessionId,
        );
        setWorkState({ draftSessionId: saved.id });
      } catch {
        // History off or full: the draft stays in this tab.
      }
    },
    [backend],
  );

  const cancelPendingSave = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => cancelPendingSave, [cancelPendingSave]);

  const saveNow = useCallback(() => {
    cancelPendingSave();
    return saveDraft(getWorkState().draft);
  }, [cancelPendingSave, saveDraft]);

  const setText = useCallback(
    (value: string) => {
      setWorkState({ draft: value });
      cancelPendingSave();
      if (value.trim()) {
        timer.current = setTimeout(() => void saveDraft(value), DRAFT_SAVE_DELAY_MS);
      }
    },
    [saveDraft, cancelPendingSave],
  );

  const setOptions = useCallback((patch: Partial<ConvertOptions>) => {
    setWorkState({ options: { ...getWorkState().options, ...patch } });
  }, []);

  const startOver = useCallback(
    (value: string) => {
      setWorkState({
        activeId: null,
        draftSessionId: null,
        runIds: [],
        reportIndex: 0,
      });
      setText(fromBulletin(value));
    },
    [setText],
  );

  const pickExample = useCallback(
    (type: TacProduct) => startOver(CONVERT_EXAMPLES[type] ?? ''),
    [startOver],
  );

  const reset = useCallback(() => startOver(''), [startOver]);

  const upload = useCallback(
    async (file: File) => {
      setUploadError(null);
      try {
        const read = await readReportFile(file);
        if (read.kind === 'tac') {
          startOver(read.text);
          return;
        }
        startOver('');
        putResult(xmlReport(read.text, read.name), 0);
      } catch (error) {
        setUploadError(
          error instanceof UploadError ? error.message : WORK_COPY.fileUnreadable,
        );
      }
    },
    [startOver],
  );

  return {
    text,
    options,
    uploadError,
    setText,
    setOptions,
    pickExample,
    reset,
    load: startOver,
    upload,
    cancelPendingSave,
    saveNow,
  };
}

/**
 * Report for an uploaded IWXXM file: no TAC to convert; it goes to Validate.
 * @param xml - IWXXM document
 * @param name - File name
 * @example
 * // xmlReport('<iwxxm:METAR/>', 'a.xml');
 */
export function xmlReport(xml: string, name: string): WorkReport {
  return {
    id: newReportId(),
    sessionId: null,
    tac: '',
    product: productOfXml(xml),
    source: name,
    outputName: name.replace(/\.xml$/i, ''),
    outcome: 'converted',
    xml,
    notes: [],
    groups: [],
    stop: null,
    failure: null,
    validation: VALIDATION_NOT_RUN,
    createdAt: new Date().toISOString(),
  };
}
