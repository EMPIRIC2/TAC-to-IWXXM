/**
 * Convert, Results and History words, as the design writes them.
 * [Corpus: ui-style §Convert §Results §History] [Corpus: tests TC-UIR-211]
 */
import { describe, expect, it } from 'vitest';

import { collectOperatorVisibleCopy } from './operatorVisibleCopy';
import {
  WORK_COPY,
  attentionTitle,
  convertedSub,
  emptiedCount,
  failedTitle,
  groupHint,
  groupPosition,
  groupsAnswer,
  importedCount,
  notesAnswer,
  notesHint,
  passedSub,
  plural,
  purgesOn,
  recentLabel,
  reportOf,
  stepOf,
  stepsLeftHint,
  stepsTag,
  uncheckedNote,
  validationAnswer,
  workPagesCopyEntries,
} from './workPagesCopy';

describe('work pages copy', () => {
  it('writes the design sentences', () => {
    expect(recentLabel(4)).toBe('Recent (4)');
    expect(failedTitle(1)).toBe('Not converted. 1 error to fix');
    expect(failedTitle(2)).toBe('Not converted. 2 errors to fix');
    expect(groupPosition(2, 8, 'station identifier')).toBe(
      'Group 2 of 8 · station identifier',
    );
    expect(uncheckedNote(6)).toBe(
      'The 6 groups after it were not checked. Warnings and info notes appear once the error is fixed.',
    );
    expect(uncheckedNote(1)).toContain('The 1 group after it');
    expect(notesHint(0, 0)).toBe('0 errors · 0 warnings');
    expect(notesHint(1, 1)).toBe('1 error · 1 warning');
    expect(convertedSub(5, 3)).toBe('0 errors · 5 notes · validation 3 of 5');
    expect(passedSub(5, 0)).toBe('XSD and Schematron passed · 5 notes');
    expect(passedSub(1, 2)).toBe('Checks passed (2 skipped on this server) · 1 note');
    expect(stepOf(3, 3)).toBe('Step 3 of 3');
    expect(stepsTag(3)).toBe('3/5');
    expect(stepsLeftHint(3)).toBe('2 steps left');
    expect(stepsLeftHint(4)).toBe('1 step left');
    expect(stepsLeftHint(5)).toBe('All steps passed');
    expect(validationAnswer(3)).toBe('3 of 5 steps passed. 2 left.');
    expect(validationAnswer(5)).toBe('All 5 steps passed.');
    expect(notesAnswer(0, 0, 5)).toBe('No errors or warnings. 5 info notes.');
    expect(notesAnswer(1, 2, 1)).toBe('1 error, 2 warnings. 1 info note.');
    expect(groupsAnswer(9, 0)).toBe('9 groups, all decoded.');
    expect(groupsAnswer(9, 2)).toBe('9 groups, 2 not decoded.');
    expect(attentionTitle(3)).toBe('3 reports need attention');
    expect(attentionTitle(1)).toBe('1 report needs attention');
    expect(purgesOn('8 Jan 2027')).toBe('Deleted for good on 8 Jan 2027');
    expect(importedCount(1)).toBe('Imported 1 report');
    expect(emptiedCount(2)).toBe('Deleted 2 reports for good');
    expect(reportOf(2, 5)).toBe('Report 2 of 5');
    expect(plural(0, 'note')).toBe('0 notes');
  });

  it.each([
    ['attn', 0, 'None. Failed reports appear here.'],
    ['attn', 3, '3 failed. Fix each one and convert again.'],
    ['prog', 0, 'None. Drafts you start appear here.'],
    ['prog', 1, '1 saved, not converted yet.'],
    ['done', 0, 'None yet. Converted reports appear here.'],
    ['done', 2, '2 reports converted.'],
    ['trash', 0, 'Empty. Reports stay here for 30 days.'],
    ['trash', 1, '1 report. Each is deleted 30 days after it moved here.'],
  ] as const)('group hint %s %i', (group, count, text) => {
    expect(groupHint(group, count)).toBe(text);
  });

  it('registers every string in the operator copy catalog', () => {
    const entries = workPagesCopyEntries();
    expect(entries.find((e) => e.id === 'work.offlineTitle')?.text).toBe(
      WORK_COPY.offlineTitle,
    );
    expect(entries.find((e) => e.id === 'work.recent-label')?.text).toBe('Recent (4)');
    const catalog = collectOperatorVisibleCopy().map((e) => e.id);
    expect(catalog).toContain('work.passedTitle');
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });
});
