/**
 * UJ-089 — Convert declutter results drawer + Settings cog (H4–H5).
 *
 * Spec: docs/user-journeys.md UJ-089; docs/test-plan.md TC-UX-DECLUTTER-*.
 * [Corpus: product §F7] [Corpus: journeys §UJ-089] [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';
import {
  convertManualMetar,
  openBetaNavItem,
  openConverterForE2e,
} from './playwright-e2e-helpers';

const METAR_TAC = 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990=';

async function stubConvertApis(page: Page): Promise<void> {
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
        summary: 'METAR',
      }),
    });
  });
  await page.route('**/api/v1/convert', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            name: 'manual_input.txt',
            content: '<iwxxm:METAR>mock-success</iwxxm:METAR>',
            tac_input: METAR_TAC,
            source: 'manual_input',
            size_bytes: 39,
          },
        ],
        errors: [],
        issues: [],
        total_processed: 1,
        successful: 1,
        failed: 0,
      }),
    });
  });
}

test.describe('UJ-089 — Convert results drawer declutter', () => {
  test('drawer tabs, Settings cog, no Compare versions after convert', async ({
    page,
  }) => {
    await stubConvertApis(page);
    await openConverterForE2e(page);

    await convertManualMetar(page, METAR_TAC);

    const drawer = page.getByTestId('convert-results-drawer');
    await expect(drawer).toBeVisible({ timeout: 15_000 });
    await expect(drawer).toHaveAttribute('data-open', 'true');
    await expect(page.getByTestId('convert-results-tab-iwxxm')).toBeVisible();
    await expect(page.getByTestId('convert-results-tab-console')).toBeVisible();
    await expect(page.getByTestId('convert-results-tab-decoder')).toBeVisible();
    await expect(page.getByTestId('convert-results-tab-downloads')).toBeVisible();
    // Opposite state: IWXXM / TAC Validation / Decoder / Downloads stay; Map tab is gone.
    await expect(page.getByTestId('convert-results-tab-map')).toHaveCount(0);

    await page.getByTestId('convert-results-tab-downloads').click();
    await expect(page.getByTestId('convert-downloads-panel')).toBeVisible();

    // Settings cog + setup fields belong to the Convert view — assert them here,
    // while Convert is active (EV-e2e-tab-clear-validation feasibility §uj089 fix).
    await expect(page.getByTestId('convert-settings-cog')).toHaveAttribute(
      'aria-label',
      'Settings',
    );
    await page.getByTestId('convert-settings-cog').click();
    await expect(page.getByTestId('convert-setup')).toBeVisible();
    await expect(page.getByTestId('product-type-select')).toBeVisible();
    await expect(page.getByTestId('examples-select')).toBeVisible();
    // Opposite state: product/examples are not mid-stack above the TAC panes.
    await expect(page.getByTestId('convert-body')).not.toContainText('Product type');
    // Opposite state: Compare versions chrome used to render after convert (removed).
    await expect(page.getByTestId('output-version-compare')).toHaveCount(0);

    // Map remains on the dedicated Live map page only. Leaving Convert for Live
    // map hides the keep-mounted Convert Settings cog (TC-EV-TABCLR-010/011):
    // assert VISIBILITY, since the hidden wrapper keeps the node in the DOM.
    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-world-map')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('convert-settings-cog')).not.toBeVisible();
    await expect(page.getByTestId('convert-setup')).not.toBeVisible();
  });
});
