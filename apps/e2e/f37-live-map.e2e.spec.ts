/**
 * F37 Live map — green canvas + red API failure chrome (HF-live-map-not-working).
 *
 * [Corpus: product §F37] [Corpus: api §Live map] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import { openPublicConverter } from './playwright-e2e-helpers';

test.describe('F37 Live map', () => {
  test('TC-F37-MAP-001 green: Live map page shows canvas and map chrome', async ({
    page,
  }) => {
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ places: [] }),
      });
    });

    await openPublicConverter(page);
    await page.getByTestId('shell-nav-visuals').click();
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-world-map')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-map-canvas')).toBeVisible();
    await expect(page.getByTestId('live-map-mode-group')).toBeVisible();
    // Opposite state: Convert Settings stay off Live map.
    await expect(page.getByTestId('convert-setup')).not.toBeVisible();
  });

  test('TC-F37-MAP-002 red: live-map API failure shows error chrome', async ({
    page,
  }) => {
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'API key required' }),
      });
    });

    await openPublicConverter(page);
    await page.getByTestId('shell-nav-visuals').click();
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-world-map')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-map-error')).toBeVisible({
      timeout: 15_000,
    });
    // Canvas host still mounts (tiles layer); failure is operator-visible chrome.
    await expect(page.getByTestId('live-map-canvas')).toBeVisible();
  });

  test('TC-F37-MAP-003 success: cached places clear empty-status chrome', async ({
    page,
  }) => {
    // TAF with a wide validity window so Active reports (when on) keeps the place.
    const tac = 'TAF KJFK 040400Z 0404/0504 27010KT P6SM FEW050';
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            {
              place_key: 'KJFK',
              product: 'taf',
              latitude: 40.64,
              longitude: -73.78,
              geometry: { kind: 'point' },
              reports: [
                {
                  observed_at: new Date().toISOString(),
                  tac,
                },
              ],
            },
          ],
          space_weather: [],
        }),
      });
    });

    await openPublicConverter(page);
    await page.getByTestId('shell-nav-visuals').click();
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-map-canvas')).toBeVisible();
    await expect(page.getByTestId('live-map-status')).not.toHaveText(
      /No reports in this view/i,
      { timeout: 15_000 },
    );
  });
});
