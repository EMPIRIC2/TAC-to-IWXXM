/**
 * UJ-026 / #667 — METAR REMARKS exclusion (API + UI smoke).
 *
 * Spec: docs/user-journeys.md UJ-026; docs/test-plan.md TC-F6-013.
 * F21: public convert — no Auth login / Bearer.
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConvertDownloadsTab,
  openConvertSettings,
  openPublicConverter,
  playwrightApiBaseUrl,
} from './playwright-e2e-helpers';

const TAC_RMK = 'METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176=';

test.describe('UJ-026: METAR REMARKS exclusion', () => {
  test('API: convert returns REMARKS_EXCLUDED', async ({ request }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      data: {
        tac: TAC_RMK,
        product: 'METAR',
        iwxxm_version: '2025-2',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    const codes = payload.reports[0].issues.map((i: { code?: string }) => i.code);
    expect(codes).toContain('REMARKS_EXCLUDED');
    const xml = payload.reports[0].iwxxm;
    expect(xml).not.toContain('iwxxm-us:Addendum');
  });

  test('UI: convert with RMK still yields results', async ({ page }) => {
    await openPublicConverter(page);
    await openConvertSettings(page);
    await page.getByTestId('product-type-select').selectOption('METAR');
    await page.keyboard.press('Escape');
    await convertManualMetar(page, TAC_RMK);
    await openConvertDownloadsTab(page, 30_000);
  });
});
