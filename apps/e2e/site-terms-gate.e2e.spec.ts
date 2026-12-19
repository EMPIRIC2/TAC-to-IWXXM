/**
 * Terms acknowledgement on first Convert (shell stays visible without consent).
 */
import { expect, test } from '@playwright/test';
import { fillManualTac } from './playwright-tac-editor';

test.describe('Site terms gate', () => {
  test('blocks convert until the disclaimer is accepted', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-keep-site-terms') === '1') {
        return;
      }
      localStorage.removeItem('tac_privacy_preferences');
    });

    await page.goto('/');
    // The modal stays closed until Convert (the Convert page draws no banner).
    // Opposite state: the gate opens after the Convert click below.
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(page.getByTestId('convert-button')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Convert', exact: true }),
    ).toBeVisible();

    await fillManualTac(page, 'METAR KJFK 010000Z 00000KT 10SM SKC 10/00 A2992=');
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('site-terms-gate')).toBeVisible();
    await expect(page.getByTestId('site-terms-continue')).toBeDisabled();

    await page.getByTestId('site-terms-ack').check();
    await page.getByTestId('site-terms-continue').click();
    // Opposite state: the gate was visible before acknowledgement; Convert runs.
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(page.getByTestId('convert-result')).toBeVisible({ timeout: 45_000 });

    await page.evaluate(() => sessionStorage.setItem('e2e-keep-site-terms', '1'));
    await page.reload();
    // Opposite state: terms were acknowledged before reload (e2e-keep-site-terms).
    await expect(page.getByTestId('site-terms-gate')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Convert', exact: true }),
    ).toBeVisible();
  });
});
