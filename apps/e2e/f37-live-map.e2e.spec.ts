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

    // World zoom (Leaflet starts at 2): one chip per ICAO region, no station
    // chips. Leaflet paints three world copies; the on-screen one carries
    // data-world-copy="0".
    const onScreenChips = page.locator(
      '[data-testid="live-map-region-chip"][data-world-copy="0"]',
    );
    const namChip = onScreenChips.filter({ hasText: 'North America (NAM)' });
    await expect(namChip).toBeVisible({ timeout: 15_000 });
    await expect(namChip).toContainText('4');
    await expect(
      onScreenChips.filter({ hasText: 'Caribbean / Central America (CAR)' }),
    ).toBeVisible();
    await expect(
      page.locator('.live-map-region-chip[role="button"]').nth(0),
    ).toHaveAttribute('aria-label', /, \d+ stations?$/);
    // Opposite state: region chips are present above, and after the dive
    // below the ICAO or sub-region chips take their place.
    await expect(page.locator('.live-map-icao-marker')).toHaveCount(0);

    // Clicking a region chip flies into its members: the next level appears.
    await namChip.click();
    const nextLevel = onScreenChips
      .filter({ hasText: /USA (West|Central|Northeast|Southeast)|Canada/ })
      .or(page.locator('.live-map-icao-marker'));
    await expect(nextLevel.nth(0)).toBeVisible({ timeout: 15_000 });
    // Opposite state: the NAM chip was visible before the dive.
    await expect(namChip).toHaveCount(0);
  });
  test('TC-F37-MAP-005 station view sticks: the drill-down card survives a refetch after a pan', async ({
    page,
  }) => {
    let served = 0;
    await page.route('**/api/v1/live-map?**', async (route) => {
      served += 1;
      // Every response differs (observed_at), so each refetch repaints.
      const observedAt = new Date(Date.now() - served * 1000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            {
              place_key: 'KJFK',
              product: 'metar',
              latitude: 40.64,
              longitude: -73.78,
              geometry: { kind: 'point' },
              reports: [
                {
                  observed_at: observedAt,
                  tac: `METAR KJFK 040400Z 27010KT 10SM FEW050 20/10 A3001 RMK SERVED${served}`,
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
    await expect(page.getByTestId('live-map-canvas')).toBeVisible();
    const onScreenChips = page.locator(
      '[data-testid="live-map-region-chip"][data-world-copy="0"]',
    );
    await onScreenChips.filter({ hasText: 'North America (NAM)' }).click();
    // One station fits at station zoom at once; a denser region stops at the
    // sub-region level first, so take that step only when it is shown.
    const subregion = onScreenChips.filter({ hasText: 'USA Northeast' });
    const station = page.locator(
      '[data-testid="live-map-icao-chip"][data-world-copy="0"]',
      { hasText: 'KJFK' },
    );
    await expect(subregion.or(station)).toBeVisible({ timeout: 15_000 });
    if (await subregion.isVisible()) {
      await subregion.click();
    }
    await station.click({ timeout: 15_000 });
    const card = page.getByTestId('live-map-station-drilldown');
    await expect(card).toBeVisible({ timeout: 15_000 });
    const servedAtOpen = served;

    // Pan the map a little: bounds change, the API is asked again and serves
    // a changed report. The card must stay open on the same station and the
    // map must stay at station zoom.
    const box = await page.getByTestId('live-map-canvas').boundingBox();
    if (!box) {
      throw new Error('map canvas has no box');
    }
    await page.mouse.move(box.x + 80, box.y + box.height - 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + box.height - 60, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => served, { timeout: 15_000 }).toBeGreaterThan(servedAtOpen);
    await page.waitForTimeout(1500);
    await expect(card).toBeVisible();
    await expect(page.getByTestId('live-map-station-icao')).toHaveText(/KJFK/);
    await expect(station).toBeVisible();
    // Opposite state: region chips were visible before the dive above.
    await expect(onScreenChips).toHaveCount(0);
  });
});

/**
 * F37 Live map — stations table, row click and health overlay (FR-080).
 *
 * [Corpus: product §F37] [Corpus: tests]
 */
test.describe('F37 Live map stations table', () => {
  const stationPlace = (
    place_key: string,
    latitude: number,
    longitude: number,
    body: string,
  ): Record<string, unknown> => ({
    place_key,
    product: 'metar',
    latitude,
    longitude,
    geometry: { kind: 'point' },
    reports: [
      {
        observed_at: new Date().toISOString(),
        tac: `METAR ${place_key} 040400Z ${body}`,
      },
    ],
  });

  const openLiveMap = async (page: import('@playwright/test').Page) => {
    await openPublicConverter(page);
    await page.getByTestId('shell-nav-visuals').click();
    await expect(page.getByTestId('live-map-canvas')).toBeVisible({ timeout: 15_000 });
  };

  test('TC-F37-020 stations table lists the stations in view and Find narrows them', async ({
    page,
  }) => {
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            stationPlace('KJFK', 40.64, -73.78, '27010KT 10SM FEW050 20/10 A3001'),
            stationPlace(
              'KLAX',
              33.94,
              -118.41,
              '25015G25KT 6SM -RA BKN020 18/15 A2992',
            ),
          ],
          space_weather: [],
        }),
      });
    });
    await openLiveMap(page);
    await expect(page.getByTestId('live-map-station-table')).toBeVisible({
      timeout: 15_000,
    });
    // World zoom shows region chips: the table waits for a Find term first.
    await expect(page.getByTestId('live-map-table-zoom-in')).toBeVisible({
      timeout: 15_000,
    });
    await page.getByTestId('live-map-table-find').fill('K');
    const jfk = page.getByTestId('live-map-station-row-KJFK');
    await expect(jfk).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('live-map-station-row-KLAX')).toBeVisible();
    await expect(page.getByTestId('live-map-table-count')).toHaveText('2 of 2');
    await expect(page.getByTestId('live-map-station-row-KLAX')).toContainText(
      'WSW 15 kt, gusts 25',
    );
    await page.getByTestId('live-map-table-find').fill('KL');
    await expect(page.getByTestId('live-map-table-count')).toHaveText('1 of 2');
    // Opposite state: the KJFK row was visible before Find narrowed the table.
    await expect(jfk).toHaveCount(0);
  });

  test('TC-F37-021 a table row click opens the station drill-down card', async ({
    page,
  }) => {
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            stationPlace('KJFK', 40.64, -73.78, '27010KT 10SM FEW050 20/10 A3001'),
          ],
          space_weather: [],
        }),
      });
    });
    await openLiveMap(page);
    await page.getByTestId('live-map-table-find').fill('KJFK');
    const row = page.getByTestId('live-map-station-row-KJFK');
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.click();
    const card = page.getByTestId('live-map-station-drilldown');
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('live-map-station-icao')).toHaveText(/KJFK/);
    await expect(page.getByTestId('live-map-station-keygrid')).toBeVisible();
    await expect(page.getByTestId('live-map-station-action-close')).toBeVisible();
  });

  test('TC-F37-022 Health overlay toggle shows the Grade column and grades the row', async ({
    page,
  }) => {
    await page.route('**/api/v1/live-map?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            stationPlace('KJFK', 40.64, -73.78, '27010KT 10SM FEW050 20/10 A3001'),
          ],
          space_weather: [],
        }),
      });
    });
    await page.route('**/api/v1/station-health?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          window: '6h',
          computed_at: new Date().toISOString(),
          stations: [
            {
              icao: 'KJFK',
              name: 'John F Kennedy Intl',
              wmo_region: 'IV',
              overall_grade: 'B',
              overall_score: 82,
              products: [],
              tier1_dimensions: [
                {
                  id: 'metar_availability',
                  label: 'METAR availability',
                  score_pct: 83,
                  band: 'ok',
                  numerator: 5,
                  denominator: 6,
                  source: 'WMO 306',
                },
              ],
            },
          ],
          summary: { station_count: 1, grade_counts: { B: 1 } },
        }),
      });
    });
    await openLiveMap(page);
    await page.getByTestId('live-map-table-find').fill('KJFK');
    await expect(page.getByTestId('live-map-station-row-KJFK')).toBeVisible({
      timeout: 15_000,
    });
    const columns = page.getByTestId('live-map-station-table-columns');
    await expect(columns).not.toContainText('Grade');
    await page.getByTestId('live-map-table-health-overlay').check();
    await expect(columns).toContainText('Grade');
    await expect(page.getByTestId('live-map-station-grade-KJFK')).toHaveText(/B/, {
      timeout: 15_000,
    });
  });
});
