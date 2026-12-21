/**
 * UJ-054 / TC-UX-INSTR — operator Help opens instructions.
 *
 * Phase 3: Help is a page of sections (one open at a time), not the help
 * checklist dialog. The old dialog's sections Soft preview, Convert vs
 * Validate, bulletin_date and Caribbean pitfalls and its one-pager link are
 * gone; the page has Quick path, Paste tips, Choosing the report type,
 * Errors and notes, Sending reports and Beta label, plus a video transcript.
 *
 * [Corpus: journeys §UJ-054] [Corpus: ui-style §Help] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import { openHelpPage, openPublicConverter } from './playwright-e2e-helpers';

test.describe('UJ-054 operator Help', () => {
  test('Help opens required instruction sections and the transcript link', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await openHelpPage(page);
    await expect(page).toHaveURL(/\/help$/);
    const help = page.getByTestId('help-page');

    for (const id of [
      'quick-path',
      'paste-tac',
      'product-pick',
      'notes',
      'sending',
      'beta',
    ]) {
      await expect(help.getByTestId(`help-section-${id}`)).toBeVisible();
    }

    const quick = help.getByTestId('help-section-quick-path');
    await quick.getByRole('button').click();
    await expect(quick).toHaveAttribute('data-open', 'true');
    await expect(
      quick.getByRole('link', { name: 'Convert', exact: true }),
    ).toBeVisible();

    const transcript = help.getByRole('link', { name: 'Transcript', exact: true });
    await expect(transcript).toHaveAttribute('href', /\.md$/);
    await expect(transcript).toHaveAttribute('target', '_blank');

    // Mutation: close then re-open.
    await quick.getByRole('button').click();
    // Opposite state: the section was open before the second click.
    await expect(quick).toHaveAttribute('data-open', 'false');
    await help.getByTestId('help-section-paste-tac').getByRole('button').click();
    await expect(help.getByTestId('help-section-paste-tac')).toHaveAttribute(
      'data-open',
      'true',
    );
  });
});
