/**
 * TC-EV047-011 / TC-UX-INSTR — Help URLs for operator one-pager / handbook.
 */

import { describe, expect, it } from 'vitest';

import { OPERATOR_HANDBOOK_URL, OPERATOR_ONE_PAGER_URL } from './operatorHelp';

describe('operatorHelp (UJ-054)', () => {
  it('points Help at the same-origin public help one-pager', () => {
    expect(OPERATOR_ONE_PAGER_URL).toBe('/help-files/operator-one-pager.md');
    expect(OPERATOR_HANDBOOK_URL).toBe('/help-files/operator-handbook.md');
  });

  it('exposes the handbook URL for deeper reading', () => {
    expect(OPERATOR_HANDBOOK_URL).toContain('/help-files/operator-handbook.md');
  });
});
