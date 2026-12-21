/**
 * Run a convert (Decode, TAC syntax, Convert), cancel it, validate the
 * result, and say when the service is unreachable.
 * [Corpus: fr FR-085 FR-086] [Corpus: ui-style §Convert]
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { ConvertOptions, WorkReport } from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import {
  CONVERT_STEPS,
  convertReport,
  resolveProduct,
  splitReports,
  validateReport,
  type ConvertStep,
} from '@/utils/convertFlow';
import { reportPayload, type HistoryBackend } from '@/utils/historyBackend';
import { stemFromFirstTac } from '@/utils/outputFilename';
import { WorkApiError } from '@/utils/workApi';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { formatTime } from '@/utils/historyRows';
import { getWorkState, patchReport, putReport, setWorkState } from '@/utils/workStore';

/**
 * Page phase that is not a report outcome.
 * @example
 * const phase = 'working';
 */
export type RunPhase = 'idle' | 'working' | 'offline';

/**
 * Offline panel facts.
 * @example
 * const facts = { lastTried: '18:00', code: 'offline' };
 */
export interface OfflineFacts {
  lastTried: string;
  code: string;
}

/**
 * Progress of a running convert.
 * @example
 * const progress = { step: 'syntax', index: 0, total: 1 };
 */
export interface RunProgress {
  step: ConvertStep;
  index: number;
  total: number;
}

/**
 * What the run hook gives the page.
 * @example
 * // const { phase, run, cancel } = useConvertRun(…);
 */
export interface ConvertRun {
  phase: RunPhase;
  progress: RunProgress | null;
  offline: OfflineFacts | null;
  validating: boolean;
  /** Plain message of the last refused or unreadable request; stays until the next run. */
  error: string | null;
  run: (text: string, options: ConvertOptions) => Promise<void>;
  cancel: () => void;
  validate: (report: WorkReport) => Promise<void>;
}

/**
 * New report id.
 * @example
 * // newReportId();
 */
export function newReportId(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Output name for a report: the operator's name, else the station stem.
 * @example
 * // outputNameFor('METAR TTPP 111800Z=', '', 0, 1);
 */
export function outputNameFor(
  tac: string,
  chosen: string,
  index: number,
  total: number,
): string {
  const base = chosen.trim() || stemFromFirstTac(tac);
  return total > 1 ? `${base}_${index + 1}` : base;
}

/** Save a report to History; History being off or full never stops the page. */
async function saveToHistory(
  backend: HistoryBackend,
  report: WorkReport,
  sessionId: string | null,
): Promise<void> {
  try {
    const saved = await backend.save(reportPayload(report), sessionId);
    patchReport(report.id, { sessionId: saved.id });
  } catch {
    // History off (privacy), storage full or account unreachable: the report stays in this tab.
  }
}

/**
 * Convert, cancel and validate for the Convert page.
 * @param backend - History storage for the operator
 * @param token - Bearer JWT for signed-in calls
 * @example
 * // const run = useConvertRun(historyBackend(undefined), undefined);
 */
export function useConvertRun(
  backend: HistoryBackend,
  token: string | undefined,
): ConvertRun {
  const [phase, setPhase] = useState<RunPhase>('idle');
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [offline, setOffline] = useState<OfflineFacts | null>(null);
  const [validating, setValidating] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const validatingNow = useRef(false);
  const mounted = useRef(true);

  // Leaving the page stops its run, so a run never goes on unseen (ADV-FE-03).
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  const fail = useCallback((error: unknown) => {
    if (error instanceof WorkApiError && error.kind === 'aborted') {
      setPhase('idle');
      if (mounted.current) {
        toast.message(WORK_COPY.cancelled);
      }
      return;
    }
    if (error instanceof WorkApiError && error.kind !== 'http') {
      setOffline({ lastTried: formatTime(new Date().toISOString()), code: error.code });
      setPhase('offline');
      return;
    }
    setPhase('idle');
    // Only our own errors carry operator words; anything else is an answer the page could not read.
    const message =
      error instanceof WorkApiError ? error.message : WORK_COPY.unreadableAnswer;
    setLastError(message);
    toast.error(message);
  }, []);

  const run = useCallback(
    async (text: string, options: ConvertOptions) => {
      if (controller.current) {
        return;
      }
      const product = resolveProduct(text, options.product);
      const reports = splitReports(text, product, options.multiple);
      const abort = new AbortController();
      controller.current = abort;
      setPhase('working');
      setOffline(null);
      setLastError(null);
      let sessionId = getWorkState().draftSessionId;
      try {
        for (const [index, tac] of reports.entries()) {
          const fields = await convertReport(tac, options, {
            signal: abort.signal,
            token,
            onStep: (step) => setProgress({ step, index, total: reports.length }),
          });
          if (abort.signal.aborted) {
            throw new WorkApiError('aborted', 'Cancelled');
          }
          const report: WorkReport = {
            ...fields,
            id: newReportId(),
            sessionId: null,
            tac,
            source: options.multiple ? `report ${index + 1}` : 'paste',
            outputName: outputNameFor(tac, options.outputName, index, reports.length),
            validation: VALIDATION_NOT_RUN,
            createdAt: new Date().toISOString(),
          };
          putReport(report);
          await saveToHistory(backend, report, sessionId);
          sessionId = null;
        }
        setWorkState({ draftSessionId: null });
        setPhase('idle');
      } catch (error) {
        fail(error);
      } finally {
        controller.current = null;
        setProgress(null);
      }
    },
    [backend, token, fail],
  );

  const cancel = useCallback(() => {
    controller.current?.abort();
  }, []);

  const validate = useCallback(
    async (report: WorkReport) => {
      if (validatingNow.current) {
        return;
      }
      validatingNow.current = true;
      setValidating(true);
      setLastError(null);
      try {
        const { decoded, ...validation } = await validateReport(
          String(report.xml),
          report.product,
          { token },
        );
        // An uploaded IWXXM file has no TAC to decode: its decoded rows come from Validate.
        const groups = report.groups.length ? report.groups : decoded;
        const next = { ...report, validation, groups };
        patchReport(report.id, { validation, groups });
        await saveToHistory(backend, next, report.sessionId);
      } catch (error) {
        fail(error);
      } finally {
        validatingNow.current = false;
        setValidating(false);
      }
    },
    [backend, token, fail],
  );

  return {
    phase,
    progress,
    offline,
    validating,
    error: lastError,
    run,
    cancel,
    validate,
  };
}

/**
 * One-based step number of a convert step.
 * @example
 * // stepNumber('convert'); // 3
 */
export function stepNumber(step: ConvertStep): number {
  return CONVERT_STEPS.indexOf(step) + 1;
}
