/**
 * Results words: report picker labels, the TAC text of a note, answers.
 * [Corpus: fr FR-087] [Corpus: ui-style §Results]
 */
import type { NoteLevel, WorkNote, WorkReport } from '@/models/workReport';
import { stepsDone } from '@/utils/convertFlow';
import { sessionTitle } from '@/utils/historyBackend';
import { formatShortWhen } from '@/utils/historyRows';
import { WORK_COPY, passedSub } from '@/utils/workPagesCopy';
import {
  plainNotes,
  resultStage,
  skippedSteps,
  validHeadline,
} from '../convert/convertResultModel';

/**
 * Picker label: `SIGMET LPPO · 8 Dec 02:25`.
 * @example
 * // pickerLabel(report);
 */
export function pickerLabel(
  report: Pick<WorkReport, 'tac' | 'product' | 'source' | 'createdAt'>,
): string {
  const title = report.tac ? sessionTitle(report.tac, report.product) : report.source;
  return `${title} · ${formatShortWhen(report.createdAt)}`;
}

/**
 * TAC text that a note points at. Empty when the note has no span or is about
 * the whole report.
 * @example
 * // noteText({ code: 'X', message: '', level: 'info', start: 0, end: 5 }, 'METAR TTPP='); // 'METAR'
 */
export function noteText(note: WorkNote, tac: string): string {
  const text = tac.slice(note.start ?? 0, note.end ?? 0).trim();
  return text === tac.trim() ? '' : text;
}

/**
 * Results strip.
 * @example
 * const strip = { tone: 'error', title: 'Not converted', sub: '' };
 */
export interface ResultsStrip {
  tone: 'info' | 'success' | 'error';
  title: string;
  sub: string;
}

/**
 * Results strip for a report.
 * @example
 * // resultsStrip(report);
 */
export function resultsStrip(report: WorkReport): ResultsStrip {
  if (report.outcome === 'failed') {
    return {
      tone: 'error',
      title: WORK_COPY.resultsFailedTitle,
      sub: report.stop?.message ?? report.failure ?? '',
    };
  }
  const stage = resultStage(report);
  if (stage === 'valid') {
    const headline = validHeadline(report);
    const sub =
      headline.tone === 'success'
        ? WORK_COPY.resultsAllPassed
        : passedSub(
            plainNotes(report).length,
            skippedSteps(report),
            report.validation.unchecked,
          );
    return { ...headline, sub };
  }
  if (stage === 'invalid') {
    return {
      tone: 'error',
      title: WORK_COPY.invalidTitle,
      sub: report.validation.messages[0] ?? WORK_COPY.validationFailed,
    };
  }
  return { tone: 'info', title: WORK_COPY.convertedTitle, sub: WORK_COPY.resultsNext };
}

/**
 * Files answer.
 * @example
 * // filesAnswer(report);
 */
export function filesAnswer(report: WorkReport): string {
  if (!report.xml) {
    return WORK_COPY.filesTacOnly;
  }
  return resultStage(report) === 'valid'
    ? WORK_COPY.filesValid
    : WORK_COPY.filesPreview;
}

/**
 * Steps done, re-exported for the Results tags.
 * @example
 * // doneSteps(report);
 */
export function doneSteps(report: WorkReport): number {
  return stepsDone(report);
}

/** Tag look of each note level. */
export const LEVEL_TAG: Record<NoteLevel, [string, string]> = {
  error: ['wp-tag--error', WORK_COPY.error],
  warning: ['wp-tag--warning', WORK_COPY.warning],
  info: ['wp-tag--info', WORK_COPY.info],
};
