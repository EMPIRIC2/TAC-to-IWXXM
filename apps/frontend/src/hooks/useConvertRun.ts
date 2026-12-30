/**
 * Convert reports one after another, stop, validate the results in the same
 * way, and pause when the service is unreachable.
 * [Corpus: fr FR-085 FR-086 FR-111] [Corpus: ui-style §Convert]
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { WorkReport } from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';
import {
  convertReport,
  isRefused,
  refusedFields,
  validateReport,
  type ConvertCall,
  type ConvertedFields,
  type ConvertJob,
} from '@/utils/convertFlow';
import { idsNow, placesNow, reportRows } from '@/utils/convertRows';
import { reportPayload, type HistoryBackend } from '@/utils/historyBackend';
import { stemFromFirstTac } from '@/utils/outputFilename';
import { WorkApiError } from '@/utils/workApi';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { formatTime } from '@/utils/historyRows';
import { getWorkState, patchReport, putResult, setWorkState } from '@/utils/workStore';

/**
 * Page phase that is not a report outcome.
 * @example
 * const phase = 'working';
 */
export type RunPhase = 'idle' | 'working' | 'offline';

/**
 * Offline panel facts, and what Try again does.
 * @example
 * // const facts: OfflineFacts = { lastTried: '18:00', code: 'NETWORK_ERROR', action: 'convert' };
 */
export interface OfflineFacts {
  lastTried: string;
  code: string;
  action: 'convert' | 'validate';
}

/**
 * One report of a run and its place in the text.
 * @example
 * // const job: RunJob = { index: 0, tac: 'METAR TTPP=', product: 'METAR', keepRemarks: true, outputName: 'METARTTP' };
 */
export interface RunJob extends ConvertJob {
  index: number;
  outputName: string;
}

/**
 * What the run hook gives the page.
 * @example
 * // const { phase, run, cancel } = useConvertRun(…);
 */
export interface ConvertRun {
  phase: RunPhase;
  /** Reports still to do; the first one is in progress. */
  left: readonly RunJob[];
  offline: OfflineFacts | null;
  validating: boolean;
  /** Plain message of the last refused or unreadable request; stays until the next run. */
  error: string | null;
  /** Convert the reports; `drafted` ends when the whole text is in History. */
  run: (jobs: readonly RunJob[], drafted?: Promise<void>) => Promise<void>;
  /** Stop the run; finished reports stay. */
  cancel: () => void;
  validate: (reports: readonly WorkReport[]) => Promise<void>;
  /** Close the message of the last run. */
  dismiss: () => void;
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

/** Convert one report; a refused report is a failed one, not the end of the run. */
async function fieldsOf(job: RunJob, call: ConvertCall): Promise<ConvertedFields> {
  try {
    return await convertReport(job, call);
  } catch (error) {
    const refused = refusedFields(job, error);
    if (refused) {
      return refused;
    }
    throw error;
  }
}

/** Whether every report of the text has its result. */
function isAllDone(keepRemarks: boolean): boolean {
  return reportRows(getWorkState(), keepRemarks, []).every(({ state }) =>
    ['converted', 'failed'].includes(state),
  );
}

/**
 * Put the result of a report in the store and in History. The operator can
 * change the text during a run, so the result goes to the place that the
 * report has now.
 */
async function keepResult(
  backend: HistoryBackend,
  job: RunJob,
  fields: ConvertedFields,
  drafted: Promise<void>,
): Promise<void> {
  const report: WorkReport = {
    ...fields,
    id: newReportId(),
    sessionId: null,
    tac: job.tac,
    keepRemarks: job.keepRemarks,
    source: `report ${job.index + 1}`,
    outputName: job.outputName,
    validation: VALIDATION_NOT_RUN,
    createdAt: new Date().toISOString(),
  };
  const work = getWorkState();
  setWorkState({ runIds: idsNow(work) });
  putResult(report, placesNow(work, [job])[0] ?? job.index);
  if (!isAllDone(job.keepRemarks)) {
    await saveToHistory(backend, report, null);
    return;
  }
  // The draft holds the reports that have no result; the last result takes its place.
  await drafted;
  const { draftSessionId } = getWorkState();
  setWorkState({ draftSessionId: null });
  await saveToHistory(backend, report, draftSessionId);
}

/** Validate one file; a refused file is one that failed, not the end of all. */
async function checkFile(
  xml: string,
  token: string | undefined,
): ReturnType<typeof validateReport> {
  try {
    return await validateReport(xml, { token });
  } catch (error) {
    if (isRefused(error)) {
      const messages = [error.message];
      return { ...VALIDATION_NOT_RUN, state: 'failed', messages, decoded: [] };
    }
    throw error;
  }
}

/**
 * Convert, stop and validate for the Convert page.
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
  const [left, setLeft] = useState<readonly RunJob[]>([]);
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

  const fail = useCallback((error: unknown, action: OfflineFacts['action']) => {
    if (error instanceof WorkApiError && error.kind === 'aborted') {
      setPhase('idle');
      if (mounted.current) {
        toast.message(GUIDED_COPY.stopped);
      }
      return;
    }
    if (error instanceof WorkApiError && error.kind !== 'http') {
      const lastTried = formatTime(new Date().toISOString());
      setOffline({ lastTried, code: error.code, action });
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
    async (jobs: readonly RunJob[], drafted = Promise.resolve()) => {
      if (controller.current) {
        return;
      }
      const abort = new AbortController();
      controller.current = abort;
      setPhase('working');
      setOffline(null);
      setLastError(null);
      try {
        for (const [place, job] of jobs.entries()) {
          if (placesNow(getWorkState(), [job]).length === 0) {
            continue;
          }
          setLeft(jobs.slice(place));
          const fields = await fieldsOf(job, { signal: abort.signal, token });
          if (abort.signal.aborted) {
            throw new WorkApiError('aborted', 'Stopped');
          }
          await keepResult(backend, job, fields, drafted);
        }
        setPhase('idle');
      } catch (error) {
        fail(error, 'convert');
      } finally {
        controller.current = null;
        setLeft([]);
      }
    },
    [backend, token, fail],
  );

  const cancel = useCallback(() => {
    controller.current?.abort();
  }, []);

  const dismiss = useCallback(() => {
    setPhase('idle');
    setOffline(null);
    setLastError(null);
  }, []);

  const validateOne = useCallback(
    async (report: WorkReport) => {
      const { decoded, ...validation } = await checkFile(String(report.xml), token);
      // An uploaded IWXXM file has no TAC to decode: its decoded rows come from Validate.
      const groups = report.groups.length ? report.groups : decoded;
      patchReport(report.id, { validation, groups });
      const next = { ...report, validation, groups };
      await saveToHistory(backend, next, report.sessionId);
    },
    [backend, token],
  );

  const validate = useCallback(
    async (reports: readonly WorkReport[]) => {
      if (validatingNow.current) {
        return;
      }
      validatingNow.current = true;
      setValidating(true);
      dismiss();
      try {
        for (const report of reports) {
          if (mounted.current) {
            await validateOne(report);
          }
        }
      } catch (error) {
        fail(error, 'validate');
      } finally {
        validatingNow.current = false;
        setValidating(false);
      }
    },
    [validateOne, fail, dismiss],
  );

  return {
    phase,
    left,
    offline,
    validating,
    error: lastError,
    run,
    cancel,
    validate,
    dismiss,
  };
}
