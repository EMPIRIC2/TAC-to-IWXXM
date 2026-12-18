/**
 * UX-2026-11-07-convert-chrome-polish — convert chrome polish (H4–H5).
 *
 * [Corpus: ui-style] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import { openPublicConverter } from './playwright-e2e-helpers';

test.describe('UX-2026-11-07 convert chrome polish', () => {
  test('empty state uses converter chrome; product + settings layout; no console panels', async ({
    page,
  }) => {
    await openPublicConverter(page);

    // Opposite state: convert-empty-hero can match if the marketing hero returns.
    await expect(page.getByTestId('convert-empty-hero')).toHaveCount(0);
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('convert-chrome-toolbar')).toBeVisible();

    const toolbar = page.getByTestId('convert-chrome-toolbar');
    await expect(toolbar.getByTestId('product-type-select')).toBeVisible();
    await expect(toolbar.getByTestId('convert-settings-cog')).toBeVisible();

    const productBox = await toolbar.getByTestId('product-type-select').boundingBox();
    const cogBox = await toolbar.getByTestId('convert-settings-cog').boundingBox();
    expect(productBox && cogBox).toBeTruthy();
    if (productBox && cogBox) {
      expect(cogBox.x).toBeGreaterThan(productBox.x);
    }

    // The shared page footer is one line of links. [Corpus: ui-style §Page footer]
    const footer = page.getByTestId('operator-footer');
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole('link', { name: 'GitHub', exact: true }),
    ).toBeVisible();
    await expect(footer.getByTestId('footer-feedback')).toBeVisible();
    // Opposite state: the collapse handle left with the full-width bar.
    await expect(page.getByTestId('operator-footer-collapse')).toHaveCount(0);
  });
});
