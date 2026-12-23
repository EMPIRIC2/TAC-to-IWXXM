/**
 * Operator-visible words for Convert, Results and History, as the design
 * canvas writes them (Convert.dc.html, Results.dc.html, Main.dc.html).
 * Every string is registered in the operator copy catalog.
 * [Corpus: ui-style §Convert §Results §History] [Corpus: fr FR-085 to FR-089]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Fixed strings, by catalog id suffix. */
export const WORK_COPY = {
  convertTitle: 'Convert',
  recent: 'Recent',
  options: 'Options',
  tacTerm: 'TAC',
  tacTip:
    'Traditional alphanumeric code: the coded text form of a METAR, TAF, SIGMET or similar report.',
  reportHeading: 'report',
  detected: 'detected',
  examples: 'Examples',
  examplesLabel: 'Load an example report',
  tacLabel: 'TAC report text',
  newTac: 'New TAC',
  convert: 'Convert',
  converting: 'Converting…',
  downloadLatest: 'Download latest',
  draftEmpty: 'The result appears here after you convert.',
  failedSub: 'No IWXXM was made. Fix the report and convert again.',
  editReport: 'Edit the report',
  whereStopped: 'Where it stopped',
  error: 'Error',
  toFix: 'To fix:',
  workingStep: 'Step',
  cancel: 'Cancel',
  cancelled: 'Conversion cancelled. Your report is unchanged.',
  stepDecode: 'Decode',
  stepSyntax: 'TAC syntax',
  stepConvert: 'Convert',
  stepXsd: 'XSD',
  stepSchematron: 'Schematron',
  iwxxm: 'IWXXM',
  xsdTip:
    'XML schema check. It confirms the IWXXM file has the right structure and data types.',
  schematronTip:
    'Rule check that runs after the schema. It tests conditions the schema cannot, such as fields that must appear together.',
  stepDone: 'done',
  stepPassed: 'passed',
  stepWorking: 'working',
  stepNotRun: 'not run',
  stepFailed: 'failed',
  stepSkipped: 'skipped on this server',
  offlineTitle: "Can't reach the conversion service",
  unreadableAnswer: 'The service sent an answer the page could not read. Try again.',
  tooManyRequests: 'Too many requests. Wait a minute, then convert again.',
  requestTooLarge:
    'The report is too large for the service. Split it into smaller reports.',
  serviceError: 'The conversion service hit an error. Try again in a moment.',
  requestRefused: 'The service refused the request.',
  offlineSub: 'Your report is saved on this device. Nothing was lost.',
  serviceStatus: 'Service status',
  tryAgain: 'Try again',
  stillWorks: 'Still works',
  stillWorks1: 'Editing this report',
  stillWorks2: 'History and drafts on this device',
  stillWorks3: 'Rule catalogs and Code names',
  needsConnection: 'Needs a connection',
  needsConnection1: 'Convert and Validate IWXXM',
  needsConnection2: 'Live map and Station health',
  needsConnection3: 'Dissemination',
  lastTried: 'Last tried',
  convertedTitle: 'Converted. IWXXM is not validated yet',
  passedTitle: 'Passed — IWXXM ready to send',
  notCompleteTitle: 'Not complete — part of the report is not in the IWXXM',
  partlySub: 'No errors in the rules that ran',
  invalidTitle: 'Not valid. IWXXM failed validation',
  reviewInResults: 'Review in Results',
  copyXml: 'Copy XML',
  copied: 'IWXXM copied',
  copyFailed: 'Could not copy. Select the IWXXM text and copy it.',
  validate: 'Validate IWXXM',
  validating: 'Validating…',
  downloadXml: 'Download .xml',
  send: 'Send',
  notes: 'Notes',
  decoded: 'Decoded',
  decodedHint: 'Plain words for each group',
  notValidated: 'Not validated yet',
  validated: 'Validated',
  validationFailed: 'Validation failed',
  validation: 'Validation',
  allStepsPassed: 'All steps passed',
  files: 'Files',
  filesHint: 'This session',
  download: 'Download',
  remove: 'Remove',
  downloadZip: 'Download all as ZIP',
  profileLabel: 'Profile: ICAO / WMO',
  annex3: 'Annex 3',
  annex3Tip:
    'ICAO Annex 3 sets the international rules for aviation weather reports. The profile is the edition used to decode this report.',
  annex3Edition: '(2025)',
  noNotes: 'No notes.',
  reportOptions: 'Report options',
  recentWork: 'Recent work',
  close: 'Close',
  reportType: 'Report type',
  autoDetect: 'Auto-detect',
  uploadFile: 'Upload a file',
  dropHere: 'Drop .txt .metar .tac .xml .gz here',
  chooseFile: 'Choose file',
  fileTooLarge: 'The file is larger than 1 MB. Choose a smaller file.',
  fileUnreadable: 'The file could not be read. Choose a text, XML or .gz file.',
  fileEmpty: 'The file is empty.',
  fileTypeRefused: 'This file type is not accepted. Use .txt .metar .tac .xml or .gz.',
  outputFilename: 'Output filename',
  savesAs: 'Saves as',
  keepRemarks: 'Keep remarks',
  remarksTip:
    'Remarks are the extra notes after RMK at the end of a report. They are outside the international format.',
  multipleReports: 'Multiple reports',
  draftsLocal: 'Drafts stay on this device',
  draftsAccount: 'Drafts are saved to your account',
  signInToSave: 'Sign in to save work',
  done: 'Done',
  openHistory: 'Open History',
  noRecent: 'No recent work yet.',
  statusFailed: 'Failed',
  statusInProgress: 'In progress',
  statusFinished: 'Finished',
  statusInTrash: 'In trash',
  tooLong:
    'The report is longer than 100,000 characters. Split it into smaller reports.',
  emptyReport: 'Paste or type a report first.',
  tooManyReports: 'One run takes up to 200 reports. Split the text into smaller runs.',
  resultsTitle: 'Results',
  resultsSub: 'One report at a time. Open a row to look closer.',
  reportToReview: 'Report to review',
  editInConvert: 'Edit in Convert',
  resultsEmptyTitle: 'No report to review yet',
  resultsEmptyBody:
    'Convert a report first. Each report you convert this session is listed here.',
  convertAReport: 'Convert a report',
  resultsNext: 'Next: validate the IWXXM before you send it.',
  resultsAllPassed: 'All 5 validation steps passed.',
  resultsFailedTitle: 'Not converted. Fix the report in Convert',
  decodedGroups: 'Decoded groups',
  showGroup: 'Show group',
  info: 'Info',
  warning: 'Warning',
  iwxxmElement: 'IWXXM element (sample excerpt)',
  notesOnGroup: 'Notes on this group',
  none: 'None.',
  noElement: '(not written to the IWXXM report)',
  notDecoded: 'Not decoded',
  fileToShow: 'File to show',
  rawTac: 'Raw TAC',
  filesValid: 'IWXXM (validated) and the raw TAC.',
  filesPreview: 'IWXXM preview (not validated) and the raw TAC.',
  filesTacOnly: 'Raw TAC only. No IWXXM was made.',
  historyTitle: 'History',
  savedOnDevice: 'Saved on this device',
  syncedToAccount: 'Synced to your account',
  signInToSync: 'Sign in to sync',
  searchHistory: 'Search history',
  searchPlaceholder: 'Station or text, e.g. TTPP',
  more: 'More',
  import: 'Import',
  export: 'Export',
  newConversion: 'New conversion',
  attentionNext: 'Next: open the latest one and fix its first note.',
  openLatest: 'Open the latest',
  groupAttention: 'Needs attention',
  groupProgress: 'In progress',
  groupFinished: 'Finished',
  groupTrash: 'Trash',
  finishedEmpty: 'Converted reports appear here and stay until you remove them.',
  trashEmpty: 'Nothing in the trash.',
  progressNone: 'None. Drafts you start appear here.',
  attentionNone: 'None. Failed reports appear here.',
  rawTacLabel: 'Raw TAC',
  firstNote: 'First note to fix',
  openInConvert: 'Open in Convert',
  continue: 'Continue',
  notConvertedYet: 'Not converted yet',
  moveToTrash: 'Move to trash',
  restore: 'Restore',
  emptyTrash: 'Empty trash',
  emptyTrashConfirm:
    'Delete every report in the trash for good? This cannot be undone.',
  deleteForGood: 'Delete for good',
  keep: 'Keep',
  noReportsTitle: 'No reports yet',
  noReportsBody:
    'Each report you convert is saved here on this device, with its notes and its IWXXM file.',
  importHistory: 'Import history',
  otherDevice: 'Used another device?',
  syncYourHistory: 'your history.',
  noMatches: 'No reports match your search.',
  historyOff:
    'History is off on this device. Turn it on in Privacy to keep your reports here.',
  historyFailed: 'History could not be loaded. Try again.',
  historyOffSub: 'History is off on this device',
  historyFailedSub: 'History could not be loaded',
  importNotJson:
    'This file is not a history file. Choose a .json file exported from History.',
  importTooLarge: 'The file is larger than 5 MB.',
  importFailed: 'Import failed. Nothing was added.',
  storageFull: 'This device is out of space. Remove some reports, then try again.',
  stationFallback: 'TAC',
} as const;

/**
 * Catalog id for each fixed string.
 * @example
 * const key = 'recent';
 */
export type WorkCopyKey = keyof typeof WORK_COPY;

/**
 * Text of the Recent button with the count of recent items.
 * @param count - Items in the Recent drawer
 * @example
 * // recentLabel(4); // 'Recent (4)'
 */
export function recentLabel(count: number): string {
  return `${WORK_COPY.recent} (${count})`;
}

/**
 * Plural helper: `1 error`, `2 errors`.
 * @param count - How many
 * @param word - Singular noun
 * @example
 * // plural(2, 'note'); // '2 notes'
 */
export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/**
 * Failed-convert title: `Not converted. 1 error to fix`.
 * @param errors - Blocking findings
 * @example
 * // failedTitle(1);
 */
export function failedTitle(errors: number): string {
  return `Not converted. ${plural(errors, 'error')} to fix`;
}

/**
 * Where-it-stopped line: `Group 2 of 8 · station identifier`.
 * @example
 * // groupPosition(2, 8, 'station identifier');
 */
export function groupPosition(index: number, count: number, role: string): string {
  return `Group ${index} of ${count} · ${role}`;
}

/**
 * Note under a failed convert about the groups after the stop.
 * @example
 * // uncheckedNote(6);
 */
export function uncheckedNote(unchecked: number): string {
  const groups = unchecked === 1 ? 'group' : 'groups';
  return `The ${unchecked} ${groups} after it were not checked. Warnings and info notes appear once the error is fixed.`;
}

/**
 * Hint beside Notes: `0 errors · 1 warning`.
 * @example
 * // notesHint(0, 1);
 */
export function notesHint(errors: number, warnings: number): string {
  return `${plural(errors, 'error')} · ${plural(warnings, 'warning')}`;
}

/**
 * Converted strip sub line: `0 errors · 5 notes · validation 3 of 5`.
 * @example
 * // convertedSub(5, 3);
 */
export function convertedSub(notes: number, stepsDone: number): string {
  return `0 errors · ${plural(notes, 'note')} · validation ${stepsDone} of 5`;
}

/**
 * Title of the strip for a report that failed no check. It says "Passed"
 * only when XSD and Schematron both ran in full and no part of the TAC is lost.
 * A lost part comes first: XSD and Schematron cannot see it.
 * @param skipped - Names of the checks the server did not run
 * @param unchecked - Schematron rules the server could not evaluate
 * @param complete - Each part of the TAC is in the IWXXM
 * @example
 * // validTitle(['Schematron'], 0);
 */
export function validTitle(
  skipped: readonly string[],
  unchecked: number,
  complete = true,
): string {
  if (!complete) {
    return WORK_COPY.notCompleteTitle;
  }
  if (skipped.length > 0) {
    return `Not fully checked — ${skipped.join(' and ')} did not run`;
  }
  if (unchecked > 0) {
    return `Partly checked — ${plural(unchecked, 'Schematron rule')} not evaluated`;
  }
  return WORK_COPY.passedTitle;
}

/**
 * Passed strip sub line.
 * @param notes - Non-blocking notes
 * @param skipped - Validation steps the server skipped
 * @param unchecked - Schematron rules the server could not evaluate
 * @example
 * // passedSub(5, 0);
 */
export function passedSub(notes: number, skipped: number, unchecked = 0): string {
  let checks = 'XSD and Schematron passed';
  if (skipped > 0) {
    checks = `Checks passed (${skipped} skipped on this server)`;
  } else if (unchecked > 0) {
    checks = WORK_COPY.partlySub;
  }
  return `${checks} · ${plural(notes, 'note')}`;
}

/**
 * Working panel step line: `Step 3 of 3`.
 * @example
 * // stepOf(3, 3);
 */
export function stepOf(step: number, total: number): string {
  return `${WORK_COPY.workingStep} ${step} of ${total}`;
}

/**
 * Validation count tag: `3/5`.
 * @example
 * // stepsTag(3);
 */
export function stepsTag(done: number): string {
  return `${done}/5`;
}

/**
 * Validation hint: `2 steps left` or `All steps passed`.
 * @example
 * // stepsLeftHint(3);
 */
export function stepsLeftHint(done: number): string {
  return done >= 5 ? WORK_COPY.allStepsPassed : `${plural(5 - done, 'step')} left`;
}

/**
 * Results validation answer.
 * @example
 * // validationAnswer(3);
 */
export function validationAnswer(done: number): string {
  return done >= 5
    ? 'All 5 steps passed.'
    : `${done} of 5 steps passed. ${5 - done} left.`;
}

/**
 * Results notes answer: `No errors or warnings. 5 info notes.`
 * @example
 * // notesAnswer(0, 0, 5);
 */
export function notesAnswer(errors: number, warnings: number, infos: number): string {
  const head =
    errors + warnings === 0
      ? 'No errors or warnings.'
      : `${plural(errors, 'error')}, ${plural(warnings, 'warning')}.`;
  return `${head} ${plural(infos, 'info note')}.`;
}

/**
 * Results decoded answer: `9 groups, all decoded.`
 * @example
 * // groupsAnswer(9, 0);
 */
export function groupsAnswer(groups: number, undecoded: number): string {
  if (undecoded === 0) {
    return `${plural(groups, 'group')}, all decoded.`;
  }
  return `${plural(groups, 'group')}, ${undecoded} not decoded.`;
}

/**
 * History heading for the attention banner.
 * @example
 * // attentionTitle(3);
 */
export function attentionTitle(count: number): string {
  return `${plural(count, 'report')} ${count === 1 ? 'needs' : 'need'} attention`;
}

/**
 * History group hint.
 * @example
 * // groupHint('attn', 3);
 */
export function groupHint(
  group: 'attn' | 'prog' | 'done' | 'trash',
  count: number,
): string {
  if (group === 'attn') {
    return count
      ? `${count} failed. Fix each one and convert again.`
      : WORK_COPY.attentionNone;
  }
  if (group === 'prog') {
    return count ? `${count} saved, not converted yet.` : WORK_COPY.progressNone;
  }
  if (group === 'done') {
    return count
      ? `${plural(count, 'report')} converted.`
      : 'None yet. Converted reports appear here.';
  }
  return count
    ? `${plural(count, 'report')}. Each is deleted 30 days after it moved here.`
    : 'Empty. Reports stay here for 30 days.';
}

/**
 * When a trashed report is deleted for good.
 * @example
 * // purgesOn('8 Jan 2027');
 */
export function purgesOn(date: string): string {
  return `Deleted for good on ${date}`;
}

/**
 * Toast after an import.
 * @example
 * // importedCount(2);
 */
export function importedCount(count: number): string {
  return `Imported ${plural(count, 'report')}`;
}

/**
 * Toast after emptying the trash.
 * @example
 * // emptiedCount(2);
 */
export function emptiedCount(count: number): string {
  return `Deleted ${plural(count, 'report')} for good`;
}

/**
 * Multi-report working line: `Report 2 of 5`.
 * @example
 * // reportOf(2, 5);
 */
export function reportOf(index: number, total: number): string {
  return `Report ${index} of ${total}`;
}

/**
 * Copy catalog entries for every string above (templates with sample values).
 * @example
 * // workPagesCopyEntries().length > 0;
 */
export function workPagesCopyEntries(): OperatorVisibleCopyEntry[] {
  const fixed = (Object.keys(WORK_COPY) as WorkCopyKey[]).map((key) => ({
    id: `work.${key}`,
    text: WORK_COPY[key],
  }));
  const samples: OperatorVisibleCopyEntry[] = [
    { id: 'work.recent-label', text: recentLabel(4) },
    { id: 'work.failed-title', text: failedTitle(1) },
    { id: 'work.group-position', text: groupPosition(2, 8, 'station identifier') },
    { id: 'work.unchecked-note', text: uncheckedNote(6) },
    { id: 'work.notes-hint', text: notesHint(0, 0) },
    { id: 'work.converted-sub', text: convertedSub(5, 3) },
    { id: 'work.passed-sub', text: passedSub(5, 0) },
    { id: 'work.passed-sub-partly', text: passedSub(5, 0, 8) },
    { id: 'work.valid-title-skipped', text: validTitle(['XSD', 'Schematron'], 0) },
    { id: 'work.valid-title-partly', text: validTitle([], 8) },
    { id: 'work.step-of', text: stepOf(3, 3) },
    { id: 'work.validation-answer', text: validationAnswer(3) },
    { id: 'work.notes-answer', text: notesAnswer(0, 0, 5) },
    { id: 'work.groups-answer', text: groupsAnswer(9, 0) },
    { id: 'work.attention-title', text: attentionTitle(3) },
    { id: 'work.group-hint-trash', text: groupHint('trash', 0) },
    { id: 'work.purges-on', text: purgesOn('8 Jan 2027') },
    { id: 'work.imported-count', text: importedCount(2) },
    { id: 'work.emptied-count', text: emptiedCount(2) },
    { id: 'work.report-of', text: reportOf(2, 5) },
  ];
  return [...fixed, ...samples];
}
