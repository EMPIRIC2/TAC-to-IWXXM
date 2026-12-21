/**
 * T025 — RMKS remarks enablement (API ICAO + UI toggle).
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
const TAC_FREE =
  'METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 WND DATA ESTMD=';

test.describe('T025: RMKS remarks enablement', () => {
  test('API: ICAO RMKS returns REMARKS_EXCLUDED (not marker residual)', async ({
    request,
  }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: TAC_RMKS,
        product: 'METAR',
        conversion_library_id: 'LIB.CONVERSION.ICAO_2025',
        iwxxm_version: '2025-2',
        lint: 'false',
        include_national_remarks: 'true',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    const codes = (payload.issues || []).map((i: { code?: string }) => i.code);
    expect(codes).toContain('REMARKS_EXCLUDED');
    expect(codes).not.toContain('REMARKS_MARKER_RESIDUAL');
  });

  test('API: US_FAA_NWS library fail-closed on product convert', async ({
    request,
  }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: TAC_FREE,
        product: 'METAR',
        conversion_library_id: 'LIB.CONVERSION.US_FAA_NWS',
        iwxxm_version: '2025-2',
        lint: 'false',
        include_national_remarks: 'true',
      },
    });
    expect([400, 422]).toContain(convert.status());
    expect(await convert.text()).toContain('US_FAA_NWS');
  });

  test('UI: enable remarks toggle then convert RMKS yields downloads', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await openConvertSettings(page);
    await page.getByTestId('product-type-select').selectOption('METAR');
    const toggle = page.getByTestId('keep-remarks-toggle');
    if (await toggle.isVisible().catch(() => false)) {
      if (!(await toggle.isChecked())) {
        await toggle.check();
      }
      expect(await toggle.isChecked()).toBe(true);
    }
    await page.keyboard.press('Escape');
    await convertManualMetar(page, TAC_RMKS);
    await openConvertDownloadsTab(page, 30_000);
  });
});
