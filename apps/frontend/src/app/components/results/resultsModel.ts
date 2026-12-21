/**
 * Results words: report picker labels, notes per decoded group, answers.
 * [Corpus: fr FR-087] [Corpus: ui-style §Results]
 */
import type {
  DecodedGroup,
  NoteLevel,
  WorkNote,
  WorkReport,
} from '@/models/workReport';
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
 * Group a note points at, by its span.
 * @example
 * // groupOfNote(note, groups);
 */
export function groupOfNote(
  note: WorkNote,
  groups: DecodedGroup[],
): DecodedGroup | null {
  if (note.start === undefined || note.end === undefined) {
    return null;
  }
  const { start, end } = note;
  const wholeReport =
    groups.length > 0 &&
    start <= groups[0]!.start &&
    end >= groups[groups.length - 1]!.end;
  if (wholeReport) {
    return null;
  }
  return groups.find((group) => group.start < end && group.end > start) ?? null;
}

/**
 * Notes on each group.
 * @example
 * // notesByGroup(report).get(1);
 */
export function notesByGroup(
  report: Pick<WorkReport, 'notes' | 'groups'>,
): Map<number, WorkNote[]> {
  const out = new Map<number, WorkNote[]>();
  for (const note of report.notes) {
    const group = groupOfNote(note, report.groups);
    if (group) {
      out.set(group.id, [...(out.get(group.id) ?? []), note]);
    }
  }
  return out;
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
