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
  groupHint,
  importedCount,
  notesAnswer,
  passedSub,
  plural,
  purgesOn,
  recentLabel,
  stepsLeftHint,
  stepsTag,
  validationAnswer,
  workPagesCopyEntries,
} from './workPagesCopy';

describe('work pages copy', () => {
  it('writes the design sentences', () => {
    expect(recentLabel(4)).toBe('Recent (4)');
    expect(convertedSub(5, 3)).toBe('0 errors · 5 notes · validation 3 of 5');
    expect(passedSub(5, 0)).toBe('XSD and Schematron passed · 5 notes');
    expect(passedSub(1, 2)).toBe('Checks passed (2 skipped on this server) · 1 note');
    expect(stepsTag(3)).toBe('3/5');
    expect(stepsLeftHint(3)).toBe('2 steps left');
    expect(stepsLeftHint(4)).toBe('1 step left');
    expect(stepsLeftHint(5)).toBe('All steps passed');
    expect(validationAnswer(3)).toBe('3 of 5 steps passed. 2 left.');
    expect(validationAnswer(5)).toBe('All 5 steps passed.');
    expect(notesAnswer(0, 0, 5)).toBe('No errors or warnings. 5 info notes.');
    expect(notesAnswer(1, 2, 1)).toBe('1 error, 2 warnings. 1 info note.');
    expect(attentionTitle(3)).toBe('3 reports need attention');
    expect(attentionTitle(1)).toBe('1 report needs attention');
    expect(purgesOn('8 Jan 2027')).toBe('Deleted for good on 8 Jan 2027');
    expect(importedCount(1)).toBe('Imported 1 report');
    expect(emptiedCount(2)).toBe('Deleted 2 reports for good');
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
