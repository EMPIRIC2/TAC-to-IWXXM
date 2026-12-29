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
import { openSection, signInWithRoutedSupabase } from './ui-redesign-phase3-helpers';

test.describe('Workflow: Conversion Parameters And Preferences', () => {
  test('changing parameters before manual conversion produces conversion output', async ({
    page,
  }) => {
    await openConverterForE2e(page);
    await openConvertSettings(page);

    // Report options (UI redesign phase 2): report type, file name, Multiple reports.
    await page.getByTestId('product-type-select').selectOption('METAR');
    await page.getByTestId('output-filename-input').fill('PARAMS');
    await page.getByTestId('convert-options-done').click();

    await convertManualMetar(
      page,
      'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990',
    );

    await openConvertIwxxmTab(page, 10_000);
    await expect(page.getByTestId('iwxxm-preview-xml')).toBeVisible();
  });

  // Display name and output extension left Preferences by design: the name
  // is on Profile › Your details for a signed-in operator, and the output
  // extension was not read anywhere. [Corpus: fr FR-098 FR-099]
  test('preferences has no display name or output extension; Profile has Name', async ({
    page,
  }) => {
    await signInWithRoutedSupabase(page);
    await openConverterForE2e(page);

    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    await expect(page.getByTestId('prefs-section-c')).toBeVisible();
    // Opposite state: Preferences has rendered its sections (above), so the
    // absences below are of a loaded page; the Name field shows on Profile below.
    await expect(page.getByTestId('preferences-display-name')).toHaveCount(0);
    await expect(page.getByTestId('preferences-output-extension')).toHaveCount(0);
    await expect(
      page
        .getByTestId('preferences-page')
        // Targets the display name field under either of its two labels.
        .getByRole('textbox', { name: /^(display name|name)$/i }),
    ).toHaveCount(0);

    await page.getByTestId('shell-tool-profile').click();
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await openSection(page, 'profile-details');
    await expect(page.getByTestId('profile-field-name')).toBeVisible();
    await expect(page.getByTestId('profile-field-name')).toHaveValue('Ana Operator');
  });
});
