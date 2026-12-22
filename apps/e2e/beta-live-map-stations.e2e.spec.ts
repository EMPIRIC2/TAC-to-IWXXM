/**
 * Beta Live map page (`/live-map`), stations, end to end against the real
 * local API: marker selection, verdict "Show", cross-page links, Stations in
 * view (Show, columns, CSV), keyboard use, and the API error state with Try
 * again.
 *
 * Live data changes between runs, so the spec asserts structure and uses the
 * seeded demo stations for exact values.
 *
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: api §Live map]
 * [Corpus: product §F37] [Corpus: tests]
 */
import fs from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  HOSTED,
  SEEDED_BAD,
  SEEDED_OK,
  clickMarker,
  headerTexts,
  markerCodes,
  openMap,
  openMapPage,
  openStations,
} from './beta-live-map-helpers';
import { seedBetaDisplay } from './playwright-beta-auth';

test.describe('Beta Live map', () => {
  // Live data and Leaflet repaints are slow on a laptop; filters chain several loads.
  test.describe.configure({ timeout: 120_000 });

  test('TC-BETA-MAP-007 clicking a marker opens Selected station with raw TAC and metric tags', async ({
    page,
  }) => {
    await openMap(page);
    await clickMarker(page, SEEDED_BAD);
    const toggle = page.getByTestId('map-selected-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toContainText(
      new RegExp(`${SEEDED_BAD}( · [^.]+)?\\. TAF timeliness 0%\\.`),
    );
    await expect(page.getByTestId('map-selected-tag')).toHaveText('0%');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('map-selected-raw')).toContainText(
      new RegExp(`^(METAR|SPECI|TAF)( COR| AMD)? ${SEEDED_BAD} `),
    );
    const panel = page.getByTestId('map-selected');
    for (const metric of [
      'METAR timeliness',
      'TAF timeliness',
      'TAC syntax valid',
      'IWXXM XSD pass',
      'METAR availability',
    ]) {
      await expect(panel.locator('dt', { hasText: metric })).toBeVisible();
    }
    // The seeded TAF timeliness 0 % is a bad tag with the ▼ mark. Only that
    // row is checked: with live refresh on, real AWC reports for the station
    // can move its other metrics.
    await expect(
      panel.locator('dt:text-is("TAF timeliness") + dd .bp-tone-bad'),
    ).toHaveText('▼ 0%');
    const okTags = panel
      .locator('dd .bp-tone-ok', { hasText: '100%' })
      .filter({ visible: true });
    await expect.poll(() => okTags.count()).toBeGreaterThan(0);

    // Another marker moves the selection.
    await clickMarker(page, SEEDED_OK);
    await expect(toggle).toContainText(
      new RegExp(`${SEEDED_OK}( · [^.]+)?\\. TAF timeliness 100%\\.`),
    );
    await expect(page.getByTestId('map-selected-tag')).toHaveText('100%');
  });

  test('TC-BETA-MAP-008 verdict Show selects the below-target station', async ({
    page,
  }) => {
    await openMap(page);
    const verdict = page.getByTestId('map-verdict');
    await expect(verdict).toContainText(/\d+ of \d+ stations (is|are) below target/);
    const show = page.getByTestId('map-verdict-show');
    const label = ((await show.textContent()) ?? '').trim();
    const code = label.replace(/^Show /, '');
    expect(code).toMatch(/^[A-Z][A-Z0-9]{3}$/);
    const sub = ((await verdict.textContent()) ?? '').match(
      new RegExp(`${code} · TAF timeliness (\\d+%)`),
    );
    expect(sub).not.toBeNull();
    await show.click();
    await expect(page.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(page.getByTestId('map-selected-toggle')).toContainText(code);
    await expect(page.getByTestId('map-selected-tag')).toHaveText(sub?.[1] ?? '');
    // The seeded station is among the stations below target.
    await openStations(page);
    await page.getByTestId('map-show').selectOption('bad');
    await expect(page.getByTestId(`map-row-${SEEDED_BAD}`)).toBeVisible();
    await expect(page.getByTestId(`map-row-${code}`)).toBeVisible();
  });

  test('TC-BETA-MAP-009 Station health and View reports open the other pages', async ({
    page,
  }) => {
    await openMap(page);
    await clickMarker(page, SEEDED_BAD);
    await page.getByTestId('map-selected-health').click();
    await expect(page).toHaveURL(
      new RegExp(`/station-health\\?station=${SEEDED_BAD}$`),
    );

    await page.goBack();
    await openMap(page);
    await clickMarker(page, SEEDED_BAD);
    await page.getByTestId('map-selected-reports').click();
    // Coloured by TAF timeliness, so the feed opens on TAF reports.
    await expect(page).toHaveURL(
      new RegExp(`/live-feed\\?station=${SEEDED_BAD}&product=TAF$`),
    );
    const search = page.getByTestId('feed-search');
    const feedError = page.getByTestId('feed-error');
    await expect(search.or(feedError)).toBeVisible({ timeout: 30_000 });
    if (await feedError.isVisible()) {
      // A busy local feed API can pass the page's 20 s timeout once.
      await page.getByTestId('feed-retry').click();
    }
    await expect(search).toHaveValue(SEEDED_BAD, { timeout: 45_000 });
  });

  test('TC-BETA-MAP-010 Stations in view: Show, columns and CSV export', async ({
    page,
  }) => {
    await openMap(page);
    await openStations(page);
    const count = Number(await page.getByTestId('map-stations-count').textContent());
    expect(count).toBeGreaterThan(0);
    const rows = page.locator('[data-testid^="map-row-"]');
    await expect(rows).toHaveCount(count);
    await expect(page.getByTestId(`map-row-${SEEDED_BAD}`)).toBeVisible();
    await expect(page.getByTestId(`map-row-${SEEDED_OK}`)).toBeVisible();

    // Show "Below target" keeps TTPP and drops on-target TBPB.
    await page.getByTestId('map-show').selectOption('bad');
    await expect(page.getByTestId(`map-row-${SEEDED_BAD}`)).toBeVisible();
    // Opposite state: the TBPB row was visible with Show "All".
    await expect(page.getByTestId(`map-row-${SEEDED_OK}`)).toHaveCount(0);
    expect(await rows.count()).toBeLessThan(count);
    await page.getByTestId('map-show').selectOption('all');
    await expect(rows).toHaveCount(count);

    // Columns: fewer by default, all after the toggle.
    const columns = page.getByTestId('map-columns-toggle');
    await expect(columns).toHaveText('All columns');
    expect(await headerTexts(page.getByTestId('map-table-few'))).toEqual([
      'Station',
      'Latest METAR (UTC)',
      'Age (min)',
      'Weather',
      'Wind (° / kt)',
      'Visibility (m)',
    ]);
    await columns.click();
    await expect(columns).toHaveText('Fewer columns');
    await expect(columns).toHaveAttribute('aria-pressed', 'true');
    const allHeaders = await headerTexts(page.getByTestId('map-table-all'));
    expect(allHeaders).toEqual([
      'Station',
      'Latest METAR (UTC)',
      'Age (min)',
      'Weather',
      'Cloud (ft)',
      'Temp / dew (°C)',
      'QNH (hPa)',
      'Wind (° / kt)',
      'Visibility (m)',
      'TAF in force',
      'METAR timeliness (%)',
      'TAF timeliness (%)',
    ]);

    // Export: the CSV header row is the all-columns header plus Name, and
    // there is one line per row shown.
    const download = page.waitForEvent('download');
    await page.getByTestId('map-export').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('live-map-stations.csv');
    const csv = fs.readFileSync((await file.path()) as string, 'utf8');
    const lines = csv.split('\r\n');
    const head = (lines[0] ?? '').split(',').map((cell) => cell.replace(/^"|"$/g, ''));
    expect(head).toEqual([allHeaders[0], 'Name', ...allHeaders.slice(1)]);
    expect(lines).toHaveLength(count + 1);
    expect(csv).toContain(`\r\n"${SEEDED_BAD}",`);
  });

  test('TC-BETA-MAP-011 keyboard only: Tab to Filters and open it with Enter', async ({
    page,
  }) => {
    await openMapPage(page);
    const toggle = page.getByTestId('map-filters-toggle');
    let reached = false;
    for (let step = 0; step < 60 && !reached; step += 1) {
      await page.keyboard.press('Tab');
      reached = await toggle.evaluate((node) => node === document.activeElement);
    }
    expect(reached).toBe(true);
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('map-filters')).toBeVisible();
    // Tab moves on through the Beta notice and the ICAO region tip to the select.
    const icao = page.getByTestId('map-filter-icao');
    let inPanel = false;
    for (let step = 0; step < 5 && !inPanel; step += 1) {
      await page.keyboard.press('Tab');
      inPanel = await icao.evaluate((node) => node === document.activeElement);
    }
    expect(inPanel).toBe(true);
    // Shift+Tab back to Filters and close it with Space.
    let back = false;
    for (let step = 0; step < 5 && !back; step += 1) {
      await page.keyboard.press('Shift+Tab');
      back = await toggle.evaluate((node) => node === document.activeElement);
    }
    expect(back).toBe(true);
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('TC-BETA-MAP-012 API failure shows the error state and Try again recovers', async ({
    page,
  }) => {
    let fail = true;
    await page.route('**/api/v1/live-map?**', async (route) => {
      if (fail) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await seedBetaDisplay(page);
    await page.goto('/live-map', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('map-error')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('map-error')).toContainText(/./);
    // Opposite state: verdict and markers show after Try again, below.
    await expect(page.getByTestId('map-verdict')).toHaveCount(0);
    await expect(page.locator('[data-testid^="map-marker-"]')).toHaveCount(0);
    fail = false;
    await page.getByTestId('map-retry').click();
    await expect(page.getByTestId('map-error')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 30_000 });
    if (!HOSTED) {
      await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
        timeout: 30_000,
      });
    }
  });

  test('TC-BETA-MAP-013 real European stations are drawn from the API answer', async ({
    page,
  }) => {
    const answered = new Set<string>();
    page.on('response', async (response) => {
      if (response.url().includes('/api/v1/live-map?') && response.ok()) {
        const body = (await response.json().catch(() => ({}))) as {
          places?: { place_key: string }[];
        };
        body.places?.forEach((place) => answered.add(place.place_key));
      }
    });
    await openMapPage(page);
    await page.getByTestId('map-filters-toggle').click();
    await page.getByTestId('map-more-filters').locator('summary').click();
    await page.getByTestId('map-filter-icao').selectOption('EUR');
    await page.getByTestId('map-filter-period').selectOption('12h');
    await page.getByTestId('map-filter-wmo').selectOption('all');
    await expect
      .poll(async () => (await markerCodes(page)).length, { timeout: 60_000 })
      .toBeGreaterThan(0);
    const codes = await markerCodes(page);
    expect(codes.filter((code) => !answered.has(code))).toEqual([]);
    await expect(page.getByTestId('map-sub')).toHaveText(/updated \d{2}:\d{2} UTC$/);
  });
});
