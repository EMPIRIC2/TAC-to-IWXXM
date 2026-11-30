/**
 * UJ-054 / TC-UX-INSTR — operator Help opens instructions + one-pager link.
 *
 * [Corpus: journeys §UJ-054] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import { openPublicConverter } from './playwright-e2e-helpers';

test.describe('UJ-054 operator Help', () => {
  test('Help opens required instruction sections and one-pager link', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('convert-help-open').click();
    const dialog = page.getByTestId('convert-help-checklist');
    await expect(dialog).toBeVisible();

    for (const id of [
      'quick-path',
      'paste-tac',
      'product-pick',
      'soft-preview',
      'convert-vs-validate',
      'bulletin-date',
      'caribbean-pitfalls',
    ]) {
      await expect(dialog.getByTestId(`convert-help-section-${id}`)).toBeVisible();
    }

    await expect(dialog.getByText('Convert vs Validate IWXXM')).toBeVisible();
    await expect(dialog.getByText('Soft preview vs Convert')).toBeVisible();
    await expect(dialog.getByText(/bulletin_date/i)).toBeVisible();

    const help = dialog.getByTestId('operator-help-link');
    await expect(help).toBeVisible();
    await expect(help).toHaveAttribute('href', /\/help\/operator-one-pager\.md/);
    await expect(help).toHaveAttribute('target', '_blank');

    // Mutation: close then re-open.
    await page.keyboard.press('Escape');
    // Opposite state: checklist visible before Escape.
    await expect(dialog).toHaveCount(0);
    await page.getByTestId('convert-help-open').click();
    await expect(page.getByTestId('convert-help-checklist')).toBeVisible();
    await expect(
      page.getByTestId('convert-help-section-caribbean-pitfalls'),
    ).toBeVisible();
  });
});
