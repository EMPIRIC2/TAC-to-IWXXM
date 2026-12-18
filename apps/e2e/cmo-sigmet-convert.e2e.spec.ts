/**
 * CMO SIGMET convert — success (KKCI) + failure (thin) surfaces in UI.
 *
 * [Corpus: product §F23] [Corpus: journeys] [Corpus: evolve-auto/test-matrix.md]
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  fillManualTac,
  openConvertConsoleTab,
  openConverterForE2e,
  openConvertIwxxmTab,
  openConvertSettings,
  openPreferencesFromShell,
} from './playwright-e2e-helpers';

const KKCI_ALFA =
  'WSNT01 KKCI 182248\n' +
  'SIGA0A\n' +
  'KZWY KZMA SIGMET ALFA 12 VALID 182248/190248 KKCI-\n' +
  'NEW YORK OCEANIC FIR MIAMI OCEANIC FIR FRQ TS OBS AT 2248Z WI\n' +
  'N2920 W07407 - N2910 W07210 - N2323 W06959 - N2316 W07234 - N2920 W07407. ' +
  'TOP FL360. MOV SSW 10KT. NC.';

const THIN_SIGMET =
  'YUDD SIGMET 2 VALID 101200/101600 YUSO-\n' +
  'YUDD SHANLON FIR/UIR OBSC TS FCST TOP FL390 MOV E 20KT WKN=';

async function selectSigmetIcao(page: import('@playwright/test').Page): Promise<void> {
  await fillManualTac(page, 'SIGMET');
  await openConvertSettings(page);
  await expect(page.getByTestId('convert-setup')).toBeVisible();
  await page.locator('#param-product').selectOption('SIGMET');
  await openPreferencesFromShell(page);
  await expect(page.getByTestId('library-pickers-bar')).toBeVisible();
  await page
    .getByTestId('conversion-library-select')
    .selectOption('LIB.CONVERSION.ICAO_2025');
  await page.getByTestId('shell-nav-converter').click();
}

test.describe('CMO SIGMET convert UI', () => {
  test('success: KKCI oceanic SIGMET shows IWXXM with sequence', async ({ page }) => {
    await openConverterForE2e(page);
    await selectSigmetIcao(page);
    await convertManualMetar(page, KKCI_ALFA);
    await openConvertIwxxmTab(page, 45_000);
    await expect(page.getByTestId('iwxxm-preview-xml')).toContainText('sequenceNumber');
    await expect(page.getByTestId('iwxxm-preview-xml')).toContainText('12');
  });

  test('failure: thin SIGMET surfaces conversion error / failed translation', async ({
    page,
  }) => {
    await openConverterForE2e(page);
    await selectSigmetIcao(page);
    await convertManualMetar(page, THIN_SIGMET);
    await openConvertConsoleTab(page);
    const errorLog = page.getByLabel('Conversion error log', { exact: true });
    const preview = page.getByTestId('iwxxm-preview-xml');
    // Either console error copy or quarantine XML must surface to the operator.
    // The log can hold notes only, so its text decides (not only that it shows).
    const consoleText = await errorLog.innerText().catch(() => '');
    if (!/translation|missing location|failed|error/i.test(consoleText)) {
      await openConvertIwxxmTab(page, 30_000);
      await expect(preview).toContainText(/translationFailedTAC|nilReason/i);
    }
  });
});
