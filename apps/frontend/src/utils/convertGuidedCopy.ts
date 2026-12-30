/**
 * Words of Guided, the report tabs, the run and the rows of the result panel.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-111]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { plural } from './workPagesCopy';

/** Fixed words. */
export const GUIDED_COPY = {
  modeGuided: 'Guided',
  addReport: 'Add report',
  input: 'Report input',
  reports: 'Reports',
  removeThis: 'Remove this report',
  newReport: 'New',
  steps: 'Steps',
  allSteps: 'All steps',
  review: 'Review',
  back: 'Back',
  next: 'Next',
  none: 'None',
  noChange: 'No change',
  skip: 'Skip for now',
  remove: 'Remove',
  needsFixing: 'Needs fixing',
  missing: 'Missing',
  optional: 'Optional',
  soFar: 'TAC so far',
  otherValue: 'Another value',
  areaHelp: 'Drag a shape onto the map, or type one corner per line',
  kindHelp: 'What kind of change is it?',
  notFinished: 'Not finished yet',
  stillNeeded: 'Still needed:',
  ready: 'Ready to convert',
  checkFirst: 'Check the report below, then convert it.',
  add: 'Add',
  addChange: 'Add a change',
  markAs: 'Mark as',
  sectionHeading: 'Heading',
  sectionHazard: 'Hazard',
  sectionArea: 'Area',
  sectionDetails: 'Details',
  stop: 'Stop',
  stopped: 'Stopped. Finished reports are kept.',
  offlineSub: 'Your reports are kept. Try again continues with the ones left.',
  converted: 'Converted',
  notConverted: 'Not converted',
  converting: 'Converting',
  waiting: 'Waiting',
  changed: 'Changed',
  notStarted: 'Not started',
  convertAgain: 'Convert again to update it',
  tacOnly: 'Converted, but the file holds only your TAC text',
  fix: 'Fix',
  breakdown: 'See breakdown',
  results: 'Result of each report',
  keepRemarks: 'Keep remarks',
  keepRemarksHint: 'Write the text after RMK in the IWXXM file as a comment',
  keepRemarksTip:
    'Remarks are the extra notes after RMK at the end of a report. They are outside the international format.',
} as const;

/**
 * Place in the questions, like `Hazard · 2 of 4`.
 * @example
 * // stepPlace('', 1, 9); // '1 of 9'
 */
export function stepPlace(section: string, step: number, total: number): string {
  const place = total === 1 ? 'One step' : `${step} of ${total}`;
  return section ? `${section} · ${place}` : place;
}

/**
 * Answered questions of a section.
 * @example
 * // doneOf(3, 4); // '3 of 4'
 */
export function doneOf(done: number, total: number): string {
  return `${done} of ${total}`;
}

/**
 * Line of the report that a question of an advisory writes.
 * @example
 * // tacLine('VOLCANO'); // 'TAC line: VOLCANO'
 */
export function tacLine(label: string): string {
  return `TAC line: ${label}`;
}

/**
 * Place in all steps, on the button of a narrow page.
 * @example
 * // stepOfAll(3, 9); // '3 of 9 steps'
 */
export function stepOfAll(step: number, total: number): string {
  return `${step} of ${plural(total, 'step')}`;
}

/**
 * Errors of a report, on its tab.
 * @example
 * // toFix(1); // '1 to fix'
 */
export function toFix(count: number): string {
  return `${count} to fix`;
}

/**
 * Remove button of a report.
 * @example
 * // removeReportLabel('TTPP'); // 'Remove TTPP'
 */
export function removeReportLabel(station: string): string {
  return station ? `${GUIDED_COPY.remove} ${station}` : GUIDED_COPY.removeThis;
}

/**
 * Words of the Convert button.
 * @param left - Reports still to convert
 * @param total - Reports of the text
 * @example
 * // convertLabel(1, 3); // 'Convert 1 left'
 */
export function convertLabel(left: number, total: number): string {
  if (total === 1 || left === 0) {
    return 'Convert';
  }
  return left === total ? `Convert ${total} reports` : `Convert ${left} left`;
}

/**
 * Title while a run goes on.
 * @example
 * // convertingTitle(2, 3); // 'Converting report 2 of 3'
 */
export function convertingTitle(place: number, total: number): string {
  return total === 1 ? 'Converting' : `Converting report ${place} of ${total}`;
}

/**
 * Title of a run with several reports.
 * @param done - Converted reports
 * @param total - Reports of the text
 * @param failed - Reports that did not convert
 * @example
 * // batchTitle(2, 3, 1); // '2 of 3 converted. 1 needs fixing'
 */
export function batchTitle(done: number, total: number, failed: number): string {
  if (done === total) {
    return `All ${total} converted. IWXXM is not validated yet`;
  }
  const needs = failed === 1 ? 'needs' : 'need';
  return `${done} of ${total} converted${failed ? `. ${failed} ${needs} fixing` : ''}`;
}

/**
 * Title when several reports are validated.
 * @example
 * // batchPassed(3, 3); // 'All 3 passed. IWXXM ready to send'
 */
export function batchPassed(passed: number, total: number): string {
  return passed === total
    ? `All ${total} passed. IWXXM ready to send`
    : `${passed} of ${total} passed and ready`;
}

/**
 * Title when some of several files failed validation.
 * @example
 * // batchInvalid(1, 3); // '1 of 3 failed validation'
 */
export function batchInvalid(failed: number, total: number): string {
  return `${failed} of ${total} failed validation`;
}

/**
 * State of a report with parts that are not in its file.
 * @example
 * // leftOutTag(1); // 'Converted, 1 part left out'
 */
export function leftOutTag(count: number): string {
  return `${GUIDED_COPY.converted}, ${plural(count, 'part')} left out`;
}

/**
 * Groups that are not in the file.
 * @example
 * // notInFile(['XX']); // 'Not in the file: XX'
 */
export function notInFile(parts: readonly string[]): string {
  return `Not in the file: ${parts.join(' · ')}`;
}

/**
 * Validate button.
 * @example
 * // validateLabel(2); // 'Validate 2'
 */
export function validateLabel(count: number): string {
  return count === 1 ? 'Validate IWXXM' : `Validate ${count}`;
}

/** Copy catalog entries. */
export const GUIDED_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  ...Object.entries(GUIDED_COPY).map(([key, text]) => ({ id: `guided.${key}`, text })),
  { id: 'guided.step-place', text: stepPlace('Hazard', 2, 4) },
  { id: 'guided.done-of', text: doneOf(3, 4) },
  { id: 'guided.tac-line', text: tacLine('VOLCANO') },
  { id: 'guided.step-of-all', text: stepOfAll(3, 9) },
  { id: 'guided.to-fix', text: toFix(1) },
  { id: 'guided.remove-report', text: removeReportLabel('TTPP') },
  { id: 'guided.convert-all', text: convertLabel(3, 3) },
  { id: 'guided.convert-left', text: convertLabel(1, 3) },
  { id: 'guided.converting', text: convertingTitle(2, 3) },
  { id: 'guided.batch-all', text: batchTitle(3, 3, 0) },
  { id: 'guided.batch-some', text: batchTitle(2, 3, 1) },
  { id: 'guided.batch-passed', text: batchPassed(3, 3) },
  { id: 'guided.batch-partly-passed', text: batchPassed(2, 3) },
  { id: 'guided.batch-invalid', text: batchInvalid(1, 3) },
  { id: 'guided.left-out', text: leftOutTag(1) },
  { id: 'guided.not-in-file', text: notInFile(['XX']) },
  { id: 'guided.validate-many', text: validateLabel(2) },
];
