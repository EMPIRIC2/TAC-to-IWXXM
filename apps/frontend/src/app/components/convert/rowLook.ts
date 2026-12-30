/**
 * Words and tones of one row of the result panel, and what Fix opens.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import type { StopPoint, WorkReport } from '@/models/workReport';
import type { ReportRow } from '@/utils/convertRows';
import { GUIDED_COPY, leftOutTag, notInFile } from '@/utils/convertGuidedCopy';
import { WORK_COPY } from '@/utils/workPagesCopy';

/**
 * Tag and words of a row.
 * @example
 * // const look: RowLook = { mark: '✓', tag: 'Converted', tone: 'success', note: '' };
 */
export interface RowLook {
  mark: '✓' | '✕' | '◐' | '○' | '!';
  tag: string;
  tone: 'success' | 'warning' | 'error' | 'info' | 'muted';
  note: string;
}

const waiting = (tag: string, note = ''): RowLook => ({
  mark: '○',
  tag,
  tone: 'muted',
  note,
});

/** Finding of the service for text that is not in the file. */
const LEFT_OUT = 'TAC_TEXT_LEFT_OUT';
/** Finding of the service for a file that has only the report text. */
const TEXT_ONLY = 'TRANSLATION_FAILED';

/** Places of the report text that are not in the file. */
function leftOutNotes(report: WorkReport): { start: number; end: number }[] {
  return report.notes.flatMap(({ code, start, end }) =>
    code === LEFT_OUT && start !== undefined && end !== undefined
      ? [{ start, end }]
      : [],
  );
}

/** Row of a file with a problem or a part that is missing. */
function convertedLook(report: WorkReport): RowLook {
  if (report.validation.state === 'failed') {
    const note = report.validation.messages[0] ?? WORK_COPY.validationFailed;
    return { mark: '!', tag: GUIDED_COPY.converted, tone: 'warning', note };
  }
  if (report.complete !== false) {
    return { mark: '✓', tag: GUIDED_COPY.converted, tone: 'success', note: '' };
  }
  const warning = { mark: '!', tone: 'warning' } as const;
  if (report.notes.some((note) => note.code === TEXT_ONLY)) {
    return { ...warning, tag: GUIDED_COPY.tacOnly, note: '' };
  }
  const parts = leftOutNotes(report).map(({ start, end }) =>
    report.tac.slice(start, end).trim(),
  );
  return parts.length > 0
    ? { ...warning, tag: leftOutTag(parts.length), note: notInFile(parts) }
    : { ...warning, tag: GUIDED_COPY.converted, note: WORK_COPY.notCompleteTitle };
}

/** First problem of a report that did not convert. */
function failedNote({ stop, failure }: WorkReport): string {
  return stop
    ? [stop.message, stop.fixHint].filter(Boolean).join(' ')
    : (failure ?? WORK_COPY.requestRefused);
}

/**
 * Tag and words of a row.
 * @example
 * // rowLook(row).tag; // 'Converted, 1 part left out'
 */
export function rowLook({ state, report }: ReportRow): RowLook {
  if (state === 'working') {
    return { mark: '◐', tag: GUIDED_COPY.converting, tone: 'info', note: '' };
  }
  if (state === 'waiting') {
    return waiting(GUIDED_COPY.waiting);
  }
  if (!report || state === 'idle') {
    return waiting(GUIDED_COPY.notStarted);
  }
  if (state === 'changed') {
    return waiting(GUIDED_COPY.changed, GUIDED_COPY.convertAgain);
  }
  return state === 'converted'
    ? convertedLook(report)
    : {
        mark: '✕',
        tag: GUIDED_COPY.notConverted,
        tone: 'error',
        note: failedNote(report),
      };
}

type FixPlace = Pick<StopPoint, 'code' | 'start' | 'end'>;

const REPORT_START: FixPlace = { code: null, start: 0, end: 0 };

/** First part that is not in the file; else the first place with a problem. */
function leftOutPlace(report: WorkReport): FixPlace {
  const place =
    leftOutNotes(report)[0] ??
    report.notes.find((note) => note.level !== 'info' && note.start !== undefined);
  return { ...REPORT_START, start: place?.start ?? 0, end: place?.end ?? 0 };
}

/**
 * Place that Fix goes to, or null when the row needs no fix.
 * @example
 * // fixPlace(row)?.start;
 */
export function fixPlace({ state, report }: ReportRow): FixPlace | null {
  if (!report) {
    return null;
  }
  if (state === 'failed') {
    return report.stop ?? REPORT_START;
  }
  const isLeftOut = report.complete === false && report.tac !== '';
  return state === 'converted' && isLeftOut ? leftOutPlace(report) : null;
}
