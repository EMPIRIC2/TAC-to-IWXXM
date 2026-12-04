/**
 * CMO UX streamlining — Convert / Validate / remarks / residuals E2E.
 *
 * Journeys (tests only, not UI copy): UJ-001, UJ-002, UJ-026, UJ-058, UJ-070.
 * [Corpus: ui-style] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';
import {
  fillManualTac,
  openConvertDecoderTab,
  openConvertDownloadsTab,
  openPublicConverter,
  playwrightApiBaseUrl,
  selectInputMode,
} from './playwright-e2e-helpers';

const METAR_TAC = 'METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176=';
const METAR_WITH_RESIDUAL =
  'METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 XX99 RMK AO2=';
const BROKEN_XML = '<not-a-valid-iwxxm>broken</not-a-valid-iwxxm>';

async function stubHappyConvert(page: Page): Promise<void> {
  await page.route('**/api/v1/lint-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, issues: [], fixes: [], product: 'METAR' }),
    });
  });
  await page.route('**/api/v1/decode-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: 'METAR',
        segments: [{ start: 0, end: 5, code: 'METAR', explanation: 'Report type' }],
        residuals: [],
        summary: 'METAR at KJFK',
      }),
    });
  });
  await page.route('**/api/v1/convert', async (route) => {
    const body = route.request().postDataBuffer()?.toString('utf8') ?? '';
    const includeNational =
      /name="include_national_remarks"\r?\n\r?\n([^\r\n]+)/.exec(body)?.[1] ?? 'true';
    const issues =
      includeNational === 'false'
        ? [
            {
              code: 'REMARKS_EXCLUDED',
              severity: 'info',
              message: 'National remarks after RMK were left out of IWXXM.',
            },
          ]
        : [
            {
              code: 'REMARKS_EXCLUDED',
              severity: 'info',
              message: 'National remarks after RMK were left out of IWXXM.',
            },
          ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            name: 'manual_input.txt',
            content: '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"/>',
            tac_input: METAR_TAC,
          },
        ],
        errors: [],
        issues,
        ok: true,
        total_processed: 1,
        successful: 1,
        failed: 0,
      }),
    });
  });
}

test.describe('CMO UX — convert / validate / remarks / residuals', () => {
  test('API contract: happy convert + remarks off returns REMARKS_EXCLUDED', async ({
    request,
  }) => {
    const on = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: METAR_TAC,
        product: 'METAR',
        conversion_library_id: 'LIB.CONVERSION.ICAO_2025',
        iwxxm_version: '2025-2',
        lint: 'false',
        include_national_remarks: 'true',
      },
    });
    expect(on.status()).toBe(200);
    const onBody = await on.json();
    expect(onBody.successful ?? onBody.results?.length).toBeGreaterThan(0);

    const off = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: METAR_TAC,
        product: 'METAR',
        conversion_library_id: 'LIB.CONVERSION.ICAO_2025',
        iwxxm_version: '2025-2',
        lint: 'false',
        include_national_remarks: 'false',
      },
    });
    expect(off.status()).toBe(200);
    const offBody = await off.json();
    const codes = (offBody.issues || []).map((i: { code?: string }) => i.code);
    expect(codes).toContain('REMARKS_EXCLUDED');
  });

  test('API contract: malformed WMO heading returns INVALID_AHL', async ({
    request,
  }) => {
    const bad = await request.post(`${playwrightApiBaseUrl()}/api/v1/convert`, {
      multipart: {
        manual_text: 'QQXX31 TNCM 081200\nMETAR TNCM 081200Z 10010KT 9999 FEW018=',
        product: 'METAR',
        lint: 'false',
      },
    });
    expect(bad.status()).toBe(422);
    const detail = (await bad.json()).detail;
    expect(detail.code).toBe('INVALID_AHL');
    expect(String(detail.message)).toMatch(/abbreviated heading/i);
  });

  test('UI: happy convert reaches Downloads (UJ-001)', async ({ page }) => {
    await stubHappyConvert(page);
    await openPublicConverter(page);
    await fillManualTac(page, METAR_TAC);
    await expect(page.getByTestId('conversion-options')).toBeVisible();
    await expect(page.getByTestId('keep-remarks-toggle')).toBeVisible();
    await page.getByTestId('convert-button').click();
    await openConvertDownloadsTab(page, 30_000);
  });

  test('UI: Keep Remarks off posts both remarks wire flags false', async ({ page }) => {
    let postedInclude: string | null = null;
    let postedPropagate: string | null = null;
    await page.route('**/api/v1/lint-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, issues: [], fixes: [], product: 'METAR' }),
      });
    });
    await page.route('**/api/v1/decode-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          product: 'METAR',
          segments: [],
          residuals: [],
          summary: '',
        }),
      });
    });
    await page.route('**/api/v1/convert', async (route) => {
      const body = route.request().postDataBuffer()?.toString('utf8') ?? '';
      postedInclude =
        /name="include_national_remarks"\r?\n\r?\n([^\r\n]+)/.exec(body)?.[1] ?? null;
      postedPropagate =
        /name="propagate_residuals_to_remarks"\r?\n\r?\n([^\r\n]+)/.exec(body)?.[1] ??
        null;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: [
            {
              name: 'manual',
              content: '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"/>',
              tac_input: METAR_TAC,
            },
          ],
          issues: [
            {
              code: 'REMARKS_EXCLUDED',
              severity: 'info',
              message: 'National remarks after RMK were left out of IWXXM.',
            },
          ],
          errors: [],
          ok: true,
        }),
      });
    });

    await openPublicConverter(page);
    await fillManualTac(page, METAR_TAC);
    const toggle = page.getByTestId('keep-remarks-toggle');
    await expect(toggle).toBeVisible();
    await toggle.uncheck();
    await page.getByTestId('convert-button').click();
    await expect.poll(() => postedInclude).toBe('false');
    await expect.poll(() => postedPropagate).toBe('false');
  });

  test('UI: validation fail path shows Invalid status (UJ-058)', async ({ page }) => {
    await page.route('**/api/v1/validate**', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          is_valid: false,
          package_ok: false,
          profile: 'ICAO_2025',
          layers_run: ['xsd'],
          layers_passed: [],
          layers_failed: ['xsd'],
          issues: [
            {
              code: 'NOT_IWXXM',
              message: 'Not a valid IWXXM document',
              severity: 'error',
            },
          ],
          package_issues: [],
        }),
      });
    });
    await openPublicConverter(page);
    await selectInputMode(page, 'validate_iwxxm');
    const editor = page.getByLabel('Enter IWXXM XML manually', { exact: true });
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText(BROKEN_XML);
    await page.getByRole('button', { name: 'Validate IWXXM XML', exact: true }).click();
    await expect(page.getByTestId('validate-iwxxm-report')).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByTestId('validate-iwxxm-status')).toContainText(/Invalid/i);
  });

  test('UI: residual visibility on Decoder tab (UJ-070)', async ({ page }) => {
    await page.route('**/api/v1/lint-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, issues: [], fixes: [], product: 'METAR' }),
      });
    });
    await page.route('**/api/v1/decode-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          product: 'METAR',
          segments: [{ start: 0, end: 5, code: 'METAR', explanation: 'Report type' }],
          residuals: [{ start: 48, end: 52, text: 'XX99' }],
          summary: 'METAR with leftover tokens',
        }),
      });
    });

    await openPublicConverter(page);
    await fillManualTac(page, METAR_WITH_RESIDUAL);
    await expect(page.getByTestId('keep-remarks-toggle')).toBeVisible();
    await openConvertDecoderTab(page);
    await expect(page.getByTestId('decode-residuals')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId('decode-residuals')).toContainText('XX99');
  });
});
