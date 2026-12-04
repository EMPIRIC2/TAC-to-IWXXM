/**
 * CMO TAF — WMO heading + TEMPO/BECMG change groups on Convert UI path.
 *
 * [Corpus: product §F6] [Corpus: product §F20] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  fillManualTac,
  openConvertDownloadsTab,
  openPublicConverter,
} from './playwright-e2e-helpers';

const TTPP_HEADING = [
  'FTCA31 TTPP 081600',
  'TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 BECMG 0900/0902 08005KT',
  'PROB40 TEMPO 0906/0912 7000 SHRA FEW012CB=',
].join('\n');

const HEADING_ONLY = 'FTCA31 TTPP 081600\n';

async function stubWorkbenchNoise(page: Page): Promise<void> {
  await page.route('**/api/v1/lint-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, issues: [], fixes: [], product: 'TAF' }),
    });
  });
  await page.route('**/api/v1/decode-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: 'TAF',
        segments: [],
        residuals: [],
        summary: 'TAF at TTPP',
      }),
    });
  });
}

test.describe('CMO TAF heading + change groups', () => {
  test('S: heading-on TTPP paste converts successfully', async ({ page }) => {
    await stubWorkbenchNoise(page);
    const convertPosts: Request[] = [];
    await page.route('**/api/v1/convert', async (route) => {
      convertPosts.push(route.request());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: [
            {
              name: 'manual_input.txt',
              content:
                '<iwxxm:TAF><iwxxm:changeForecast changeIndicator="TEMPORARY_FLUCTUATIONS"/></iwxxm:TAF>',
              tac_input: TTPP_HEADING,
              source: 'manual_input',
              size_bytes: 80,
            },
          ],
          errors: [],
          issues: [],
          total_processed: 1,
          successful: 1,
          failed: 0,
          ok: true,
        }),
      });
    });

    await openPublicConverter(page);
    await page.getByTestId('product-type-select').selectOption('TAF');
    await fillManualTac(page, TTPP_HEADING);
    await page.getByTestId('convert-button').click();
    await openConvertDownloadsTab(page);
    await expect(page.locator('[data-testid^="result-item-"]')).toHaveCount(1);
    expect(convertPosts.length).toBeGreaterThanOrEqual(1);
    const first = convertPosts[0];
    expect(first).toBeDefined();
    const body = first!.postData() || '';
    expect(body).toMatch(/FTCA31|TTPP/);
  });

  test('F: heading-only paste surfaces empty bulletin error', async ({ page }) => {
    await stubWorkbenchNoise(page);
    await page.route('**/api/v1/convert', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          detail: {
            code: 'empty_bulletin',
            message: 'No TAC reports found after the abbreviated heading.',
          },
        }),
      });
    });

    await openPublicConverter(page);
    await page.getByTestId('product-type-select').selectOption('TAF');
    await fillManualTac(page, HEADING_ONLY);
    await page.getByTestId('convert-button').click();
    // Hard 400 detail surfaces on the status strip (not empty convert-error-cues).
    await expect(page.getByTestId('conversion-status-message')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('conversion-status-message')).toContainText(
      /abbreviated heading/i,
    );
  });
});
