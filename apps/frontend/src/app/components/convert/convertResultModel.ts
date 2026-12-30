/**
 * Words and tones of the Convert result strip and its Validation section.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import type { WorkReport } from '@/models/workReport';
import { stepsDone } from '@/utils/convertFlow';
import {
  batchInvalid,
  batchPassed,
  batchTitle,
  convertingTitle,
  GUIDED_COPY,
} from '@/utils/convertGuidedCopy';
import { convertedOf, type ReportRow } from '@/utils/convertRows';
import {
  WORK_COPY,
  convertedSub,
  passedSub,
  validTitle,
  stepsLeftHint,
  stepsTag,
} from '@/utils/workPagesCopy';

/**
 * Strip of the result panel.
 * @example
 * const strip = { tone: 'success', title: 'Converted', sub: '', icon: 'check' };
 */
export interface ResultStrip {
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  sub: string;
  icon: 'alert' | 'check' | 'close';
}

/**
 * Report stage after a convert.
 * @example
 * const stage = 'valid';
 */
export type ResultStage = 'converted' | 'valid' | 'invalid';

/**
 * Stage of a converted report.
 * @example
 * // resultStage(report);
 */
export function resultStage(report: Pick<WorkReport, 'validation'>): ResultStage {
  if (report.validation.state === 'passed') {
    return 'valid';
  }
  return report.validation.state === 'failed' ? 'invalid' : 'converted';
}

/**
 * Notes that are not errors.
 * @example
 * // plainNotes(report).length;
 */
export function plainNotes(report: Pick<WorkReport, 'notes'>) {
  return report.notes.filter((note) => note.level !== 'error');
}

/**
 * Validation steps the server skipped.
 * @example
 * // skippedSteps(report);
 */
export function skippedSteps(report: Pick<WorkReport, 'validation'>): number {
  return [report.validation.xsd, report.validation.schematron].filter(
    (s) => s === 'skipped',
  ).length;
}

/**
 * Title and tone for a report that failed no check: success only when both
 * checks ran in full and no part of the TAC is lost.
 * @example
 * // validHeadline(report);
 */
export function validHeadline(report: Pick<WorkReport, 'validation' | 'complete'>): {
  tone: 'info' | 'success';
  title: string;
} {
  const { xsd, schematron, unchecked = 0 } = report.validation;
  const skipped = [
    ...(xsd === 'skipped' ? [WORK_COPY.stepXsd] : []),
    ...(schematron === 'skipped' ? [WORK_COPY.stepSchematron] : []),
  ];
  const title = validTitle(skipped, unchecked, report.complete);
  return { tone: title === WORK_COPY.passedTitle ? 'success' : 'info', title };
}

/** Counts that decide the strip. */
interface Batch {
  total: number;
  done: WorkReport[];
  failed: number;
  invalid: WorkReport[];
}

/** Strip after the files are checked, or null while one is not. */
function checkedStrip({ total, done, invalid }: Batch): ResultStrip | null {
  if (invalid[0]) {
    const isOne = total === 1;
    const title = isOne
      ? WORK_COPY.invalidTitle
      : batchInvalid(invalid.length, done.length);
    const sub = invalid[0].validation.messages[0] ?? WORK_COPY.validationFailed;
    return { tone: 'error', title, sub, icon: 'close' };
  }
  if (done.some((report) => report.validation.state !== 'passed')) {
    return null;
  }
  const headlines = done.map(validHeadline);
  // The strip says the weakest result, so a skipped check is never hidden.
  const weakest = headlines.find((one) => one.tone === 'info');
  const first = done[0] as WorkReport;
  const icon = weakest ? 'alert' : 'check';
  if (total > 1) {
    const title = weakest?.title ?? batchPassed(done.length, total);
    return { tone: weakest ? 'info' : 'success', title, sub: '', icon };
  }
  return {
    ...(headlines[0] as ReturnType<typeof validHeadline>),
    sub: passedSub(
      plainNotes(first).length,
      skippedSteps(first),
      first.validation.unchecked,
    ),
    icon,
  };
}

/** Strip when no report has a file. */
function emptyStrip(failed: number): ResultStrip {
  return failed > 0
    ? {
        tone: 'error',
        title: GUIDED_COPY.notConverted,
        sub: WORK_COPY.failedSub,
        icon: 'close',
      }
    : {
        tone: 'info',
        title: GUIDED_COPY.changed,
        sub: GUIDED_COPY.convertAgain,
        icon: 'alert',
      };
}

/**
 * Strip above the rows: the run that goes on, or its result.
 * @param rows - Rows of the panel
 * @param isRunning - Whether a run goes on
 * @example
 * // resultStrip(rows).title; // '2 of 3 converted. 1 needs fixing'
 */
export function resultStrip(
  rows: readonly ReportRow[],
  isRunning = false,
): ResultStrip {
  const now = rows.findIndex((row) => row.state === 'working');
  if (now >= 0 || isRunning) {
    // The report in progress can be gone from the text.
    const title =
      now >= 0 ? convertingTitle(now + 1, rows.length) : convertingTitle(1, 1);
    return { tone: 'info', title, sub: '', icon: 'alert' };
  }
  const total = rows.length;
  const done = convertedOf(rows);
  const failed = rows.filter((row) => row.state === 'failed').length;
  if (done.length === 0) {
    return emptyStrip(failed);
  }
  const invalid = done.filter((report) => report.validation.state === 'failed');
  const checked = checkedStrip({ total, done, failed, invalid });
  if (checked) {
    return checked;
  }
  const first = done[0] as WorkReport;
  const converted = rows.filter((row) => row.state === 'converted').length;
  return total === 1
    ? {
        tone: 'info',
        title: WORK_COPY.convertedTitle,
        sub: convertedSub(plainNotes(first).length, stepsDone(first)),
        icon: 'alert',
      }
    : {
        tone: failed > 0 ? 'warning' : 'info',
        title: batchTitle(converted, total, failed),
        sub: '',
        icon: 'alert',
      };
}

/**
 * Report whose steps the Validation section shows for all: one that failed,
 * else one that still waits, so the steps never say more than is true.
 * @param reports - Converted reports, at least one
 * @example
 * // leastChecked(reports).validation.state;
 */
export function leastChecked(reports: readonly WorkReport[]): WorkReport {
  const withState = (state: string) =>
    reports.find((report) => report.validation.state === state);
  return withState('failed') ?? withState('not-run') ?? (reports[0] as WorkReport);
}

/**
 * Tag, tone and hint of the Validation section.
 * @example
 * const summary = { tag: 'Passed', tone: 'success', hint: '' };
 */
export interface ValidationSummary {
  tag: string;
  tone: 'success' | 'warning' | 'error';
  hint: string;
}

/**
 * Validation section tag and hint.
 * @example
 * // validationSummary(report);
 */
export function validationSummary(report: WorkReport): ValidationSummary {
  const done = stepsDone(report);
  const stage = resultStage(report);
  if (stage === 'invalid') {
    return { tag: stepsTag(done), tone: 'error', hint: WORK_COPY.validationFailed };
  }
  return {
    tag: stepsTag(done),
    tone: stage === 'valid' ? 'success' : 'warning',
    hint: stepsLeftHint(done),
  };
}
