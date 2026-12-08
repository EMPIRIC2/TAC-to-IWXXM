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

  test('TC-F37-MAP-004 clusters: Stations mode shows ICAO region chips at world zoom, chip click dives in', async ({
    page,
  }) => {
    const observedAt = new Date().toISOString();
    const station = (
      place_key: string,
      latitude: number,
      longitude: number,
    ): Record<string, unknown> => ({
      place_key,
      product: 'metar',
      latitude,
      longitude,
      geometry: { kind: 'point' },
      reports: [
        {
          observed_at: observedAt,
          tac: `METAR ${place_key} 040400Z 27010KT 10SM FEW050 20/10 A3001`,
        },
      ],
    });
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            station('KJFK', 40.64, -73.78),
            station('KLAX', 33.94, -118.41),
            station('KORD', 41.98, -87.9),
            station('CYYZ', 43.68, -79.63),
            station('MMMX', 19.44, -99.07),
            station('EGLL', 51.47, -0.46),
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
    await expect(page.getByTestId('live-map-mode-stations')).toBeChecked();

    // World zoom (Leaflet starts at 2): one chip per ICAO region, no station chips.
    const regionChips = page.getByTestId('live-map-region-chip');
    await expect(regionChips.first()).toBeVisible({ timeout: 15_000 });
    const namChip = regionChips
      .filter({ hasText: 'North America (NAM)' })
      .filter({ hasText: '4' })
      .first();
    await expect(namChip).toBeVisible();
    await expect(
      regionChips.filter({ hasText: 'Caribbean / Central America (CAR)' }).first(),
    ).toBeVisible();
    // Opposite state: these same locators can match — after the dive below the
    // ICAO chips (or sub-region chips) appear and the NAM region chip is gone.
    await expect(page.locator('.live-map-icao-marker')).toHaveCount(0);
    await expect(
      page.locator('.live-map-region-chip[role="button"]').first(),
    ).toHaveAttribute('aria-label', /, \d+ stations?$/);

    // Clicking a region chip flies into its members: the next level appears.
    await namChip.click();
    await expect(
      page
        .getByTestId('live-map-region-chip')
        .filter({ hasText: /USA (West|Central|Northeast|Southeast)|Canada/ })
        .first()
        .or(page.locator('.live-map-icao-marker').first()),
    ).toBeVisible({ timeout: 15_000 });
    await expect(regionChips.filter({ hasText: 'North America (NAM)' })).toHaveCount(0);
  });
});
