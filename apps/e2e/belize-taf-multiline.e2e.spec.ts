/**
 * Belize MANUAL_INPUT_2_2 — multiline TAF paste joins and converts as one forecast.
 *
 * Provenance: caribbean harvest id 0003 / TAFMZBZ1_20260930120906.
 * [Corpus: product §F6] [Corpus: product §F20] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  fillManualTac,
  openConvertDownloadsTab,
  openPublicConverter,
} from './playwright-e2e-helpers';

const BELIZE_MULTI = [
  'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023',
  'PROB30 TEMPO 3018/3021 TS FEW012CB',
  'PROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
].join('\n');

const BELIZE_JOINED =
  'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 PROB30 TEMPO 3018/3021 TS FEW012CB PROB30 TEMPO 0106/0115 5000 SHRA BKN015=';

async function stubWorkbenchNoise(page: Page): Promise<void> {
  await page.route('**/api/v1/lint-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        issues: [],
        fixes: [],
        product: 'TAF',
      }),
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
        summary: 'TAF at MZBZ',
      }),
    });
  });
}

test.describe('Belize multiline TAF convert', () => {
  test('paste multiline MZBZ TAF → one successful convert result', async ({ page }) => {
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
              content: '<iwxxm:TAF>MZBZ-multiline-ok</iwxxm:TAF>',
              tac_input: BELIZE_JOINED,
              source: 'manual_input',
              size_bytes: 40,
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
    await fillManualTac(page, BELIZE_MULTI);

    await page.getByTestId('convert-button').click();

    await expect.poll(() => convertPosts.length, { timeout: 15_000 }).toBe(1);
    const post = convertPosts[0]!;
    const body = post.postData() ?? '';
    expect(body).toMatch(/name="product"[\s\S]*TAF/);
    expect(body).toContain('MZBZ');
    expect(body).toContain('PROB30');

    await openConvertDownloadsTab(page, 15_000);
    await expect(page.getByTestId('convert-results-drawer')).toBeVisible();
    await expect(page.getByTestId('iwxxm-preview-xml')).toContainText(
      'MZBZ-multiline-ok',
    );
    await expect(page.getByText(/PARSE_ERROR|unable to parse TAF header/i)).toHaveCount(
      0,
    );
  });
});
