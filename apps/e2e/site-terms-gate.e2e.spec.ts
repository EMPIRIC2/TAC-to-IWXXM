/**
 * Terms acknowledgement on first Convert (shell stays visible without consent).
 */
import { expect, test } from '@playwright/test';

test.describe('Site terms gate', () => {
  test('blocks convert until the disclaimer is accepted', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-keep-site-terms') === '1') {
        return;
      }
      localStorage.removeItem('tac_privacy_preferences');
    });

    await page.goto('/');
    await expect(page.getByTestId('site-terms-banner')).toBeVisible();
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(page.getByTestId('convert-button')).toBeVisible();
    await expect(page.getByRole('heading', { name: /^TAC to IWXXM$/ })).toBeVisible();

    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('site-terms-gate')).toBeVisible();
    await expect(page.getByTestId('site-terms-continue')).toBeDisabled();

    await page.getByTestId('site-terms-ack').check();
    await page.getByTestId('site-terms-continue').click();
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(page.getByTestId('site-terms-banner')).toHaveCount(0);

    await page.evaluate(() => sessionStorage.setItem('e2e-keep-site-terms', '1'));
    await page.reload();
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(page.getByTestId('site-terms-banner')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /^TAC to IWXXM$/ })).toBeVisible();
  });
});
