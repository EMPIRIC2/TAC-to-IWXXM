/**
 * T025 — RMKS remarks (API + UI).
 * [Corpus: product F21/F35]
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConvertDownloadsTab,
  openConvertSettings,
  openPublicConverter,
  playwrightApiBaseUrl,
} from './playwright-e2e-helpers';

const TAC_RMKS = 'METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 SLP176=';

test.describe('T025: RMKS remarks', () => {
  test('API: RMKS returns REMARKS_EXCLUDED (not marker residual)', async ({
    request,
  }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      data: {
        tac: TAC_RMKS,
        product: 'METAR',
        iwxxm_version: '2025-2',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    const codes = payload.reports[0].issues.map((i: { code?: string }) => i.code);
    expect(codes).toContain('REMARKS_EXCLUDED');
    expect(codes).not.toContain('REMARKS_MARKER_RESIDUAL');
  });

  test('UI: a report with RMKS converts and downloads', async ({ page }) => {
    await openPublicConverter(page);
    await openConvertSettings(page);
    await page.getByTestId('product-type-select').selectOption('METAR');
    await page.keyboard.press('Escape');
    await convertManualMetar(page, TAC_RMKS);
    await openConvertDownloadsTab(page, 30_000);
  });
});
