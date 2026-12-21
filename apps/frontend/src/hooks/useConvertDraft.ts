/**
 * The report in the Convert editor: text, options, examples, New TAC,
 * file upload, and a draft saved to History as the operator types.
 * [Corpus: fr FR-085 FR-086 FR-088] [Corpus: ui-style §Convert]
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ConvertOptions, WorkReport } from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { resolveProduct } from '@/utils/convertFlow';
import { productOfXml, readReportFile, UploadError } from '@/utils/convertUpload';
import { draftPayload, type HistoryBackend } from '@/utils/historyBackend';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { getWorkState, putReport, setWorkState } from '@/utils/workStore';
import { newReportId } from './useConvertRun';
import { useWorkStore } from './useWorkStore';

/** Wait after the last key before the draft is saved. */
export const DRAFT_SAVE_DELAY_MS = 1200;

/** Example reports, as the design lists them. */
export const CONVERT_EXAMPLES: Record<string, string> = {
  metar: 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=',
  speci: 'SPECI TBPB 111823Z 10018G28KT 4000 TSRA BKN015CB 26/24 Q1011=',
  taf: 'TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020 TEMPO 1118/1122 5000 SHRA BKN015=',
  sigmet:
    'WSAZ31 LPMG 080225\nLPPO SIGMET T01 VALID 080230/080630 LPPT-\nLPPO SANTA MARIA OCEANIC FIR EMBD TS FCST WI N2635 W03603 - N2852 W03849 - N3732 W03344 - N3453 W02956 - N2635 W03603 TOP FL430 MOV NNE 20KT NC=',
};

/**
 * What the draft hook gives the page.
 * @example
 * // const { text, setText, reset } = useConvertDraft(…);
 */
export interface ConvertDraft {
  text: string;
  options: ConvertOptions;
  detected: string;
  uploadError: string | null;
  setText: (text: string) => void;
  setOptions: (patch: Partial<ConvertOptions>) => void;
  pickExample: (id: string) => void;
  reset: () => void;
  /** Put a report in the editor and clear the result. */
  load: (text: string) => void;
  upload: (file: File) => Promise<void>;
  /** Drop a draft save that has not run yet (before a convert). */
  cancelPendingSave: () => void;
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
      const product = resolveProduct(value, getWorkState().options.product);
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
      setWorkState({ activeId: null, draftSessionId: null });
      setText(value);
    },
    [setText],
  );

  const pickExample = useCallback(
    (id: string) => {
      const example = CONVERT_EXAMPLES[id];
      if (example) {
        startOver(example);
      }
    },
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
        putReport(xmlReport(read.text, read.name));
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
    detected: resolveProduct(text, options.product),
    uploadError,
    setText,
    setOptions,
    pickExample,
    reset,
    load: startOver,
    upload,
    cancelPendingSave,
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
    semanticProfile: null,
    createdAt: new Date().toISOString(),
  };
}
