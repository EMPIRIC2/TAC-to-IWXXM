/**
 * T8.4 / H6 — F6.e product + Conversion library pickers (UJ-005) + UJ-008 smoke + UJ-050.
 *
 * Spec: docs/user-journeys.md UJ-005 / UJ-008 / UJ-050; docs/test-plan.md TC-F6-001,
 * TC-F6-010; TC-EVBRIDGE-007 (library hard cut).
 * F21: public convert — no Auth login fixture.
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  fillManualTac,
  openConvertDownloadsTab,
  openConvertIwxxmTab,
  openConvertSettings,
  openPreferencesFromShell,
  openPublicConverter,
  playwrightApiBaseUrl,
} from './playwright-e2e-helpers';

const METAR_TAC = 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990';
const SPECI_TAC = 'SPECI KJFK 122045Z 18012KT 5SM 15/07 A3005=';

async function requireF6ePickers(page: import('@playwright/test').Page): Promise<void> {
  // Product / params stay on Convert; library pickers live on Preferences.
  await fillManualTac(page, 'METAR');
  await openConvertSettings(page);
  await expect(page.getByTestId('convert-setup')).toBeVisible();
  await expect(page.locator('#param-product')).toBeVisible();
  await openPreferencesFromShell(page);
  await expect(page.getByTestId('library-pickers-bar')).toBeVisible();
  await expect(page.getByTestId('conversion-library-select')).toBeVisible();
  await page.getByTestId('shell-nav-converter').click();
  await openConvertSettings(page);
  await page.getByLabel('Expand parameters', { exact: true }).click();
  await expect(page.locator('#param-iwxxm-version')).toBeVisible();
}

async function selectConversionLibraryOnPreferences(
  page: import('@playwright/test').Page,
  libraryId: string,
): Promise<void> {
  await openPreferencesFromShell(page);
  await expect(page.getByTestId('conversion-library-select')).toBeVisible();
  await page.getByTestId('conversion-library-select').selectOption(libraryId);
  await page.getByTestId('shell-nav-converter').click();
  await openConvertSettings(page);
}

// App bug (phase 3): the conversion-step library pickers are no longer
// rendered anywhere (Preferences dropped them; Convert Settings still links
// "Change conversion steps in Preferences"). [Corpus: fr FR-099]
test.describe.fixme('H6 / T8.4: F6.e product + Conversion library pickers', () => {
  test('UJ-005: METAR ICAO Conversion library via product/library pickers', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await requireF6ePickers(page);

    await page.locator('#param-product').selectOption('METAR');
    await selectConversionLibraryOnPreferences(page, 'LIB.CONVERSION.ICAO_2025');
    await page.locator('#param-iwxxm-version').selectOption('2025-2');

    await convertManualMetar(page, METAR_TAC);

    await openConvertIwxxmTab(page, 30_000);
    await expect(page.getByTestId('iwxxm-preview-xml')).toBeVisible({
      timeout: 15000,
    });
  });

  test('UJ-005: SPECI via explicit product + ICAO Conversion library', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await requireF6ePickers(page);

    await page.locator('#param-product').selectOption('SPECI');
    await selectConversionLibraryOnPreferences(page, 'LIB.CONVERSION.ICAO_2025');

    await convertManualMetar(page, SPECI_TAC);

    await openConvertDownloadsTab(page, 30_000);
  });

  test('UJ-005: ICAO Conversion library selectable; US option dropped', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await requireF6ePickers(page);

    await page.locator('#param-product').selectOption('METAR');
    await openPreferencesFromShell(page);
    const conversionSelect = page.getByTestId('conversion-library-select');
    // <option> nodes are not reliably "visible" in Playwright; assert attachment + select.
    // Opposite state: US_FAA_NWS can match only if national seeds return (M1: count 0).
    await expect(
      conversionSelect.locator('option[value="LIB.CONVERSION.ICAO_2025"]'),
    ).toBeAttached();
    await expect(
      conversionSelect.locator('option[value="LIB.CONVERSION.US_FAA_NWS"]'),
    ).toHaveCount(0);
    await conversionSelect.selectOption('LIB.CONVERSION.ICAO_2025');
    await expect(conversionSelect).toHaveValue('LIB.CONVERSION.ICAO_2025');
    await page.getByTestId('shell-nav-converter').click();

    await convertManualMetar(page, METAR_TAC);

    await openConvertDownloadsTab(page, 30_000);
  });

  test('UJ-008: convert still reaches API after picker interaction', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await requireF6ePickers(page);
    const api = playwrightApiBaseUrl();
    let hit = false;
    await page.route(`${api}/api/v1/convert`, async (route) => {
      hit = true;
      await route.continue();
    });
    await selectConversionLibraryOnPreferences(page, 'LIB.CONVERSION.ICAO_2025');
    await convertManualMetar(page, METAR_TAC);
    await openConvertDownloadsTab(page, 30_000);
    expect(hit).toBe(true);
  });
});
