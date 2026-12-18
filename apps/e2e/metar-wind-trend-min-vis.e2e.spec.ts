/**
 * EV-cmo wind/TREND/vis - API+UI matrix (T026/T031/T065).
 *
 * [Corpus: product §F9/F10/F15] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConvertDownloadsTab,
  openConvertSettings,
  openPublicConverter,
  playwrightApiBaseUrl,
} from './playwright-e2e-helpers';

const T026 = 'METAR TTPP 072100Z 12008KT 070V160 7000 FEW024 31/24 Q1012 NOSIG=';
const T065 = 'METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 TEMPO 2000=';
const T031 =
  'SPECI TBPB 251705Z 08013G26KT 9999 2000NE SHRA VCSH BKN010CB BKN012 28/26 Q1016 TEMPO TSRA=';

test.describe('EV-cmo wind / TREND / visibility', () => {
  test('API success: T026 wind variation extremes in convert XML', async ({
    request,
  }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: T026,
        product: 'METAR',
        iwxxm_version: '2025-2',
        bulletin_date: '2026-10-07',
        lint: 'false',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    const xml = payload.results?.[0]?.content || '';
    expect(xml).toContain('extremeClockwiseWindDirection');
    expect(xml).toContain('extremeCounterClockwiseWindDirection');
  });

  test('API validation fail: T065 lint MISSING_VISIBILITY', async ({ request }) => {
    const lint = await request.post(`${playwrightApiBaseUrl()}/api/v1/lint-tac`, {
      multipart: {
        manual_text: T065,
        product: 'METAR',
      },
    });
    expect(lint.status()).toBe(200);
    const payload = await lint.json();
    const codes = (payload.issues || []).map((i: { code?: string }) => i.code);
    expect(codes).toContain('MISSING_VISIBILITY');
  });

  test('API success: T031 TEMPO TSRA + min-vis direction', async ({ request }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: T031,
        product: 'SPECI',
        iwxxm_version: '2025-2',
        bulletin_date: '2026-10-25',
        lint: 'false',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    const xml = payload.results?.[0]?.content || '';
    expect(xml).toContain('TEMPORARY_FLUCTUATIONS');
    expect(xml).toContain('4678/TSRA');
    expect(xml).toContain('minimumVisibility');
  });

  test('API success: TEMPO-only //// keeps notObservable', async ({ request }) => {
    const convert = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: 'METAR KJFK 231751Z AUTO 18012KT FEW040 15/07 A3005 TEMPO ////=',
        product: 'METAR',
        iwxxm_version: '2025-2',
        bulletin_date: '2026-11-23',
        lint: 'false',
      },
    });
    expect(convert.status()).toBe(200);
    const payload = await convert.json();
    expect(payload.successful).toBe(1);
    const xml = payload.results?.[0]?.content || '';
    expect(xml).toContain('nilReason="http://codes.wmo.int/common/nil/notObservable"');
  });

  test('UI: T026 convert yields downloads', async ({ page }) => {
    await openPublicConverter(page);
    await openConvertSettings(page);
    await page.getByTestId('product-type-select').selectOption('METAR');
    await page.keyboard.press('Escape');
    await convertManualMetar(page, T026);
    await openConvertDownloadsTab(page, 30_000);
  });
});
