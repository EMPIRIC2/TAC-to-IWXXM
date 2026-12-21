/**
 * F37 Live map — map canvas, API failure chrome, region filter, marker
 * selection and "Stations in view" on the Beta Live map page
 * (HF-live-map-not-working, FR-080). Mocked API answers keep the states
 * exact; `beta-live-map.e2e.spec.ts` drives the page against the real API.
 *
 * The phase 4 page has no station clusters, no grade letters and no popup
 * drill-down card: a marker click opens "Selected station" below the map.
 *
 * [Corpus: product §F37] [Corpus: api §Live map] [Corpus: ui-style §Live map]
 * [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';
import { seedBetaDisplay } from './playwright-beta-auth';
import { dismissPrivacyNoticeIfPresent } from './playwright-e2e-helpers';

/** One station point place with one METAR. */
const stationPlace = (
  place_key: string,
  latitude: number,
  longitude: number,
  body: string,
  observedAt = new Date().toISOString(),
): Record<string, unknown> => ({
  place_key,
  product: 'metar',
  latitude,
  longitude,
  geometry: { kind: 'point' },
  reports: [
    {
      observed_at: observedAt,
      tac: `METAR ${place_key} 040400Z ${body}`,
    },
  ],
});

/** Serve these places for every live-map request. */
async function servePlaces(
  page: Page,
  places: Record<string, unknown>[],
): Promise<void> {
  await page.route('**/api/v1/live-map?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ places, space_weather: [] }),
    });
  });
}

/** Open Live map from the side menu. */
async function openLiveMap(page: Page): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const item = page.getByTestId('shell-nav-visuals');
  // A cold dev server can take a while to serve the first page.
  await expect(item).toBeVisible({ timeout: 45_000 });
  await dismissPrivacyNoticeIfPresent(page);
  await item.click();
  await expect(page.getByTestId('map-page')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('map-canvas')).toBeVisible({ timeout: 15_000 });
}

test.describe('F37 Live map', () => {
  test.describe.configure({ timeout: 90_000 });
  test('TC-F37-MAP-001 green: Live map page shows canvas and map chrome', async ({
    page,
  }) => {
    await servePlaces(page, []);
    await openLiveMap(page);
    await expect(page.getByTestId('map-host')).toBeVisible();
    await expect(page.getByTestId('map-legend')).toBeVisible();
    await expect(page.getByTestId('map-colour-by')).toBeVisible();
    await expect(page.getByTestId('map-verdict')).toContainText(
      'No station is below target',
      { timeout: 15_000 },
    );
    await expect(page.getByTestId('map-stations-count')).toHaveText('0');
    // Opposite state: Convert Settings stay off Live map.
    await expect(page.getByTestId('convert-shell')).toHaveCount(0);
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
    await openLiveMap(page);
    await expect(page.getByTestId('map-error')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('map-retry')).toBeVisible();
    // Opposite state: no verdict while the API fails.
    await expect(page.getByTestId('map-verdict')).toHaveCount(0);
    // Canvas host still mounts (tiles layer); failure is operator-visible chrome.
    await expect(page.getByTestId('map-host')).toBeVisible();
  });

  test('TC-F37-MAP-003 success: cached places clear empty-status chrome', async ({
    page,
  }) => {
    await servePlaces(page, [
      stationPlace('TTPP', 10.595, -61.337, '09010KT 9999 FEW018 28/24 Q1012'),
    ]);
    await openLiveMap(page);
    await expect(page.getByTestId('map-marker-TTPP')).toBeAttached({ timeout: 15_000 });
    await expect(page.getByTestId('map-stations-count')).toHaveText('1');
    await page.getByTestId('map-stations-toggle').click();
    await expect(page.getByTestId('map-row-TTPP')).toBeVisible();
    // Opposite state: the empty line is gone once a place is cached.
    await expect(page.getByTestId('map-empty')).toHaveCount(0);
  });

  // Rewritten: station clusters and region chips are gone; the ICAO region
  // filter now decides which markers are on the map and what the chip says.
  test('TC-F37-MAP-004 region filter: ICAO region select sets the chip and the markers', async ({
    page,
  }) => {
    await servePlaces(page, [
      stationPlace('TTPP', 10.595, -61.337, '09010KT 9999 FEW018 28/24 Q1012'),
      stationPlace('KJFK', 40.64, -73.78, '27010KT 10SM FEW050 20/10 A3001'),
    ]);
    await openLiveMap(page);
    await expect(page.getByTestId('map-region-chip')).toHaveText('CAR · Caribbean');
    await expect(page.getByTestId('map-marker-TTPP')).toBeAttached({ timeout: 15_000 });
    // Opposite state: KJFK is on the map once the region is NAM, below.
    await expect(page.getByTestId('map-marker-KJFK')).toHaveCount(0);

    await page.getByTestId('map-filters-toggle').click();
    await page.getByTestId('map-filter-icao').selectOption('NAM');
    await page.getByTestId('map-more-filters').locator('summary').click();
    await page.getByTestId('map-filter-wmo').selectOption('all');
    await expect(page.getByTestId('map-region-chip')).toHaveText('NAM · North America');
    await expect(page.getByTestId('map-marker-KJFK')).toBeAttached({ timeout: 15_000 });
    // Opposite state: the CAR station was on the map before the change.
    await expect(page.getByTestId('map-marker-TTPP')).toHaveCount(0);
  });

  // Rewritten: the popup drill-down card is gone; the selection now lives in
  // "Selected station" and must survive a refetch after a pan.
  test('TC-F37-MAP-005 selection sticks: Selected station survives a refetch after a pan', async ({
    page,
  }) => {
    let served = 0;
    await page.route('**/api/v1/live-map?**', async (route) => {
      served += 1;
      // Every response differs (observed_at and remark), so each refetch repaints.
      const observedAt = new Date(Date.now() - served * 1000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          places: [
            stationPlace(
              'TTPP',
              10.595,
              -61.337,
              `09010KT 9999 FEW018 28/24 Q1012 RMK SERVED${served}`,
              observedAt,
            ),
            stationPlace('TBPB', 13.075, -59.493, '09012KT 9999 SCT020 29/23 Q1013'),
          ],
          space_weather: [],
        }),
      });
    });
    await openLiveMap(page);
    await expect(page.getByTestId('map-marker-TTPP')).toBeAttached({ timeout: 15_000 });
    await page.getByTestId('map-marker-TTPP').dispatchEvent('click');
    const toggle = page.getByTestId('map-selected-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toContainText('TTPP');
    const servedAtOpen = served;

    // Pan the map a little: bounds change, the API is asked again and serves
    // a changed report. Selected station must stay on TTPP with the new text.
    const box = await page.getByTestId('map-host').boundingBox();
    if (!box) {
      throw new Error('map host has no box');
    }
    await page.mouse.move(box.x + 80, box.y + box.height - 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + box.height - 60, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => served, { timeout: 15_000 }).toBeGreaterThan(servedAtOpen);
    await expect(page.getByTestId('map-selected-raw')).not.toContainText(
      `SERVED${servedAtOpen}=`,
      { timeout: 15_000 },
    );
    await expect(page.getByTestId('map-selected-raw')).toContainText('METAR TTPP');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toContainText('TTPP');
    // Opposite state: the other station is not the selection.
    await expect(page.getByTestId('map-marker-TBPB')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});

/**
 * F37 Live map — "Stations in view", marker selection and health scores (FR-080).
 *
 * [Corpus: product §F37] [Corpus: tests]
 */
test.describe('F37 Live map stations table', () => {
  test.describe.configure({ timeout: 90_000 });
  // Rewritten: the Find box is gone; the Show choice narrows the table.
  test('TC-F37-020 stations table lists the stations in view and Show narrows them', async ({
    page,
  }) => {
    await servePlaces(page, [
      stationPlace('TTPP', 10.595, -61.337, '27010KT 9999 FEW050 20/10 Q1012'),
      stationPlace('TBPB', 13.075, -59.493, '25015G25KT 6000 -RA BKN020 18/15 Q1010'),
    ]);
    await openLiveMap(page);
    await expect(page.getByTestId('map-stations-count')).toHaveText('2', {
      timeout: 15_000,
    });
    await page.getByTestId('map-stations-toggle').click();
    const ttpp = page.getByTestId('map-row-TTPP');
    await expect(ttpp).toBeVisible();
    await expect(page.getByTestId('map-row-TBPB')).toBeVisible();
    await page.getByTestId('map-show').selectOption('wind');
    await expect(page.getByTestId('map-row-TBPB')).toBeVisible();
    // Opposite state: the TTPP row was visible before Show narrowed the table.
    await expect(ttpp).toHaveCount(0);
  });

  // Rewritten: table rows no longer open a drill-down card; a marker click
  // opens "Selected station".
  test('TC-F37-021 a marker click opens Selected station', async ({ page }) => {
    await servePlaces(page, [
      stationPlace('TTPP', 10.595, -61.337, '27010KT 9999 FEW050 20/10 Q1012'),
    ]);
    await openLiveMap(page);
    await expect(page.getByTestId('map-marker-TTPP')).toBeAttached({ timeout: 15_000 });
    // Opposite state: Selected station starts closed.
    await expect(page.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await page.getByTestId('map-marker-TTPP').dispatchEvent('click');
    await expect(page.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(page.getByTestId('map-selected-raw')).toHaveText(
      'METAR TTPP 040400Z 27010KT 9999 FEW050 20/10 Q1012',
    );
    await expect(page.getByTestId('map-selected-health')).toBeVisible();
    await expect(page.getByTestId('map-selected-reports')).toBeVisible();
  });

  // Rewritten: the Health overlay and Grade column are gone; Tier 1 scores
  // show as timeliness percentages and drive the verdict.
  test('TC-F37-022 station health scores show as timeliness percent, never as grades', async ({
    page,
  }) => {
    await servePlaces(page, [
      stationPlace('TTPP', 10.595, -61.337, '27010KT 9999 FEW050 20/10 Q1012'),
    ]);
    await page.route('**/api/v1/station-health?**', async (route) => {
      const dim = (id: string, score_pct: number) => ({
        id,
        label: id,
        score_pct,
        band: 'ok',
        numerator: 1,
        denominator: 1,
        source: 'WMO 306',
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          window: '1d',
          computed_at: new Date().toISOString(),
          stations: [
            {
              icao: 'TTPP',
              name: 'Piarco',
              wmo_region: 'IV',
              overall_grade: 'B',
              overall_score: 82,
              products: [],
              tier1_dimensions: [
                dim('metar_timeliness', 98),
                dim('taf_timeliness', 80),
                dim('tac_syntax_validity', 100),
                dim('iwxxm_xsd_pass', 100),
              ],
            },
          ],
          summary: { station_count: 1, grade_counts: { B: 1 } },
        }),
      });
    });
    await openLiveMap(page);
    await expect(page.getByTestId('map-verdict')).toContainText(
      '1 of 1 stations is below target',
      { timeout: 15_000 },
    );
    await page.getByTestId('map-stations-toggle').click();
    await page.getByTestId('map-columns-toggle').click();
    const row = page.getByTestId('map-row-TTPP');
    await expect(row).toContainText('98');
    await expect(row).toContainText('▼ 80');
    // Opposite state: the API sent grade B; no grade appears on the page.
    await expect(page.getByTestId('map-table-all')).not.toContainText('Grade');
    await expect(row.locator('td', { hasText: /^B$/ })).toHaveCount(0);
  });
});
