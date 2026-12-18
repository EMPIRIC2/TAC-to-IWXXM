/**
 * Conversion parameters + Preferences page (EV-040 / EV-061 / EV-ui-nav-prefs-eval).
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConverterForE2e,
  openConvertIwxxmTab,
  openConvertSettings,
  openPreferencesFromShell,
} from './playwright-e2e-helpers';

test.describe('Workflow: Conversion Parameters And Preferences', () => {
  test('changing parameters before manual conversion produces conversion output', async ({
    page,
  }) => {
    await openConverterForE2e(page);
    await openConvertSettings(page);

    await page.getByLabel('Expand parameters', { exact: true }).click();
    await page.locator('#param-iwxxm-version').selectOption('2023-1');
    await page.locator('#param-on-error').selectOption('warn');

    await convertManualMetar(
      page,
      'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990',
    );

    await openConvertIwxxmTab(page, 10_000);
    await expect(page.getByTestId('iwxxm-preview-xml')).toBeVisible();
  });

  // [Contradiction] Phase 3 Preferences (FR-099) has no display name or
  // output extension, while ui-style §Preferences still lists them. Settle
  // the app or the corpus, then this test.
  test.fixme('preferences save display name and output extension', async ({ page }) => {
    await openConverterForE2e(page);

    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Preferences', exact: true }),
    ).toBeVisible();

    await page.getByTestId('preferences-display-name').fill('E2E Operator');
    await page.getByTestId('preferences-output-extension').selectOption('.iwxxm');
    await page.getByTestId('preferences-save').click();

    await expect(page.getByTestId('preferences-save-success')).toBeVisible({
      timeout: 5000,
    });
    await expect(
      page.locator('[data-sonner-toast] [data-title]', {
        hasText: /Preferences saved/i,
      }),
    ).toBeVisible();

    await page.getByTestId('shell-nav-converter').click();
    // Opposite state: preferences-page was visible after save (above).
    await expect(page.getByTestId('preferences-page')).toHaveCount(0);

    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-display-name')).toHaveValue(
      'E2E Operator',
    );
    await expect(page.getByTestId('preferences-output-extension')).toHaveValue(
      '.iwxxm',
    );
  });
});
