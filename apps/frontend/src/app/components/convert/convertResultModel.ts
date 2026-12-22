/**
 * Words and tones of the Convert result strip and its five sections.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import type { WorkReport } from '@/models/workReport';
import { stepsDone } from '@/utils/convertFlow';
import {
  WORK_COPY,
  convertedSub,
  notesHint,
  passedSub,
  validTitle,
  stepsLeftHint,
  stepsTag,
} from '@/utils/workPagesCopy';

/**
 * Strip of a converted report.
 * @example
 * const strip = { tone: 'success', title: 'Converted', sub: '', icon: 'check' };
 */
export interface ResultStrip {
  tone: 'info' | 'success' | 'error';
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

/**
 * Strip for a converted report.
 * @example
 * // resultStrip(report);
 */
export function resultStrip(report: WorkReport): ResultStrip {
  const notes = plainNotes(report).length;
  const stage = resultStage(report);
  if (stage === 'valid') {
    const headline = validHeadline(report);
    return {
      ...headline,
      sub: passedSub(notes, skippedSteps(report), report.validation.unchecked),
      icon: headline.tone === 'success' ? 'check' : 'alert',
    };
  }
  if (stage === 'invalid') {
    const sub = report.validation.messages[0] ?? WORK_COPY.validationFailed;
    return { tone: 'error', title: WORK_COPY.invalidTitle, sub, icon: 'close' };
  }
  return {
    tone: 'info',
    title: WORK_COPY.convertedTitle,
    sub: convertedSub(notes, stepsDone(report)),
    icon: 'alert',
  };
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

/**
 * Notes section hint: errors and warnings.
 * @example
 * // notesSummary(report);
 */
export function notesSummary(report: Pick<WorkReport, 'notes'>): string {
  const warnings = report.notes.filter((note) => note.level === 'warning').length;
  const errors = report.notes.filter((note) => note.level === 'error').length;
  return notesHint(errors, warnings);
}

/**
 * IWXXM section hint.
 * @example
 * // xmlHint(report);
 */
export function xmlHint(report: Pick<WorkReport, 'validation'>): string {
  const stage = resultStage(report);
  if (stage === 'valid') {
    return WORK_COPY.validated;
  }
  return stage === 'invalid' ? WORK_COPY.validationFailed : WORK_COPY.notValidated;
}

/**
 * Plain name of the conversion profile.
 * @example
 * // profileEdition('icao_2025'); // '(2025)'
 */
export function profileEdition(profile: string | null): string {
  const year = /(\d{4})/.exec(profile ?? '')?.[1];
  return year ? `(${year})` : WORK_COPY.annex3Edition;
}

/**
 * Where a report came from, as the Files list shows it.
 * @example
 * // sourceLabel(report); // 'METAR TTPP 111800Z'
 */
export function sourceLabel(report: Pick<WorkReport, 'tac' | 'source'>): string {
  if (!report.tac) {
    return report.source;
  }
  const words = report.tac.replace(/=\s*$/, '').split(/\s+/);
  return words.slice(0, 3).join(' ');
}
