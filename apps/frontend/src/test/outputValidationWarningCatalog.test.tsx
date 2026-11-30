/**
 * OUTPUT_VALIDATION_WARNING on Rule catalogs + result status (TC-F7-045).
 *
 * [Corpus: product §F7] [Corpus: product §F10] [Corpus: tests §TC-F7-045]
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LintValidationCatalogPage } from '../app/components/LintValidationCatalogPage';
import { RESULT_STATUS_NOTES, assessResultCard } from '../utils/resultCard';

const fetchLintIssueCatalog = vi.hoisted(() => vi.fn());
const fetchRuleCatalog = vi.hoisted(() => vi.fn());

vi.mock('@/utils/api', () => ({
  fetchLintIssueCatalog: (...args: unknown[]) => fetchLintIssueCatalog(...args),
  fetchRuleCatalog: (...args: unknown[]) => fetchRuleCatalog(...args),
}));

const OVW_MESSAGE =
  'IWXXM validation found issues after TAC converted to XML. Severity: warning. ' +
  'When it fires: convert produced IWXXM, then schema or Schematron checks reported ' +
  'one or more problems. Read the listed validation details before you publish. ' +
  'A converted document with these issues is not ready to publish.';

const OVW_ENTRY = {
  code: 'OUTPUT_VALIDATION_WARNING',
  severity: 'warning',
  message_template: OVW_MESSAGE,
  product: null,
  tags: ['iwxxm', 'output', 'warning'],
  family: 'iwxxm',
  issue_type: 'iwxxm_schema',
  source_access: 'public',
  source_locator:
    'Fires on convert when soft IWXXM output validation reports issues; ' +
    'aggregate warning wraps the detailed validation codes',
  source_url: 'https://github.com/wmo-im/iwxxm',
  source_attribution:
    'wmo-im-iwxxm - https://github.com/wmo-im/iwxxm - Converted IWXXM is checked',
  status: 'verified',
  semantic_profiles: [],
  exchange_profiles: [],
};

describe('OUTPUT_VALIDATION_WARNING catalog + result status (TC-F7-045)', () => {
  beforeEach(() => {
    cleanup();
    fetchLintIssueCatalog.mockReset();
    fetchRuleCatalog.mockReset();
    fetchLintIssueCatalog.mockResolvedValue({ issues: [OVW_ENTRY] });
    fetchRuleCatalog.mockResolvedValue({ items: [] });
  });

  it('lists OVW under IWXXM validation with when-it-fires copy', async () => {
    const user = userEvent.setup();
    render(<LintValidationCatalogPage />);
    await user.selectOptions(
      screen.getByTestId('lint-validation-catalog-family-filter'),
      'iwxxm',
    );
    expect(fetchLintIssueCatalog).toHaveBeenCalledWith(
      expect.objectContaining({ family: 'iwxxm' }),
    );
    const list = await screen.findByTestId('lint-validation-catalog-list');
    const entry = within(list).getByTestId(
      'lint-validation-catalog-entry-OUTPUT_VALIDATION_WARNING',
    );
    expect(entry).toHaveTextContent('OUTPUT_VALIDATION_WARNING');
    expect(entry).toHaveTextContent(/warning/i);
    await user.click(entry);
    const detail = screen.getByTestId('lint-validation-catalog-detail');
    expect(detail).toHaveTextContent(/when it fires/i);
    expect(detail).toHaveTextContent(/publish/i);
    expect(detail).toHaveTextContent(/schematron|schema/i);
  });

  it('result card surfaces OVW as notes without inventing Valid', () => {
    const card = assessResultCard({
      xml: '<iwxxm>ok</iwxxm>',
      ok: true,
      issues: [
        {
          severity: 'warning',
          message: 'report: IWXXM validation issues found - 1 issues',
          code: 'OUTPUT_VALIDATION_WARNING',
        },
      ],
    });
    expect(card.statusLabel).toBe(RESULT_STATUS_NOTES);
    expect(card.notes.map((line) => line.code)).toEqual(['OUTPUT_VALIDATION_WARNING']);
    expect(card.errors).toEqual([]);
  });
});
