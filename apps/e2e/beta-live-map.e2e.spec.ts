/**
 * Beta Live map page (`/live-map`) end to end against the real local API:
 * head and freshness, Beta notice, filters, Colour by, marker selection,
 * verdict "Show", cross-page links, Stations in view (Show, columns, CSV),
 * keyboard use, and the API error state with Try again.
 *
 * Live data changes between runs, so the spec asserts structure and uses the
 * seeded demo stations (`scripts/seed_beta_pages_demo.py`) for exact values:
 * TTPP has TAF timeliness 0 %.
 *
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: api §Live map]
 * [Corpus: product §F37] [Corpus: tests]
 */
import fs from 'node:fs';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { seedBetaDisplay } from './playwright-beta-auth';

/** Seeded station with TAF timeliness 0 %. */
const SEEDED_BAD = 'TTPP';
/** Seeded station on target for every metric. */
const SEEDED_OK = 'TBPB';

/** Legend texts per metric, from the design. */
const LEGENDS: Record<string, [string, string, string]> = {
  age: ['60 min or newer', 'Older than 60 min', 'No report'],
  mt: ['95% or above', 'Below 95%', 'None in period'],
  tt: ['95% or above', 'Below 95%', 'None in period'],
  xsd: ['95% or above', 'Below 95%', 'None in period'],
};

/** Metric names as the marker labels and verdict show them. */
const METRIC_NAMES: Record<string, string> = {
  age: 'Latest METAR age',
  mt: 'METAR timeliness',
  tt: 'TAF timeliness',
  xsd: 'IWXXM XSD pass',
};

/**
 * Open the Live map with Beta features on and wait for the markers.
 */
async function openMap(page: Page, path = '/live-map'): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('map-page')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
    timeout: 30_000,
  });
}

/** Leaflet marker click (markers can overlap, so fire the DOM event). */
async function clickMarker(page: Page, code: string): Promise<void> {
  await page.getByTestId(`map-marker-${code}`).dispatchEvent('click');
}

/** Codes of every marker on the map. */
async function markerCodes(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid^="map-marker-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute('data-testid') ?? '').slice(11)),
    );
}

/** Header texts of a table without the screen-reader tooltip text. */
async function headerTexts(table: Locator): Promise<string[]> {
  return table.locator('thead th').evaluateAll((nodes) =>
    nodes.map((node) => {
      const clone = node.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.bp-sr').forEach((sr) => sr.remove());
      return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
    }),
  );
}

/** Open "Stations in view" when it is closed. */
async function openStations(page: Page): Promise<void> {
  const toggle = page.getByTestId('map-stations-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

test.describe('Beta Live map', () => {
  // Live data and Leaflet repaints are slow on a laptop; filters chain several loads.
  test.describe.configure({ timeout: 120_000 });

  test('TC-BETA-MAP-001 page loads with the Beta tag and a real updated time', async ({
    page,
  }) => {
    await openMap(page);
    await expect(
      page.getByRole('heading', { level: 1, name: /Live map/ }),
    ).toBeVisible();
    await expect(page.getByTestId('map-beta-tag')).toHaveText('Beta');
    const sub = page.getByTestId('map-sub');
    await expect(sub).toHaveText(
      /^Aviation Weather Center · not for operational use · updated \d{2}:\d{2} UTC$/,
    );
    const hhmm = ((await sub.textContent()) ?? '').match(/(\d{2}):(\d{2}) UTC/);
    expect(hhmm).not.toBeNull();
    expect(Number(hhmm?.[1])).toBeLessThan(24);
    expect(Number(hhmm?.[2])).toBeLessThan(60);
    // No grade letters anywhere on the page.
    await expect(page.getByTestId('map-page')).not.toContainText(/\bGrade\b/);
  });

  test('TC-BETA-MAP-002 Beta notice opens and lists what works', async ({ page }) => {
    await openMap(page);
    const notice = page.getByTestId('map-beta-notice');
    await expect(notice).not.toHaveAttribute('open', /.*/);
    await notice.locator('summary').click();
    await expect(notice).toHaveAttribute('open', '');
    await expect(notice).toContainText('Station details and the stations table');
    await expect(notice).toContainText('[Confirm');
  });

  test('TC-BETA-MAP-003 Filters toggle opens and closes the panel', async ({
    page,
  }) => {
    await openMap(page);
    const toggle = page.getByTestId('map-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('map-filters')).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('map-filters')).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('map-filters')).toHaveCount(0);
  });

  test('TC-BETA-MAP-004 ICAO region, product and period filters change what is shown', async ({
    page,
  }) => {
    await openMap(page);
    await page.getByTestId('map-filters-toggle').click();
    const chip = page.getByTestId('map-region-chip');
    await expect(chip).toHaveText('CAR · Caribbean');
    const carCodes = await markerCodes(page);
    expect(carCodes).toContain(SEEDED_BAD);
    expect(carCodes).not.toContain('EGLL');

    // ICAO region EUR/NAT: Caribbean stations leave, EGLL is in.
    await page.getByTestId('map-filter-icao').selectOption('EUR');
    await expect(chip).toHaveText('EUR/NAT · Europe and North Atlantic');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toHaveCount(0, {
      timeout: 20_000,
    });
    await page.getByTestId('map-more-filters').locator('summary').click();
    await page.getByTestId('map-filter-wmo').selectOption('all');
    await expect(page.getByTestId('map-marker-EGLL')).toBeAttached({ timeout: 30_000 });

    // Back to CAR (WMO stays "All").
    await page.getByTestId('map-filter-icao').selectOption('CAR');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
      timeout: 30_000,
    });
    await expect(page.getByTestId('map-marker-EGLL')).toHaveCount(0);

    // Product SIGMET: no station markers. The live-map request asks for sigmet only.
    const sigmetRequest = page.waitForRequest(
      (request) =>
        request.url().includes('/api/v1/live-map?') &&
        new URL(request.url()).searchParams.get('products') === 'sigmet',
    );
    await page.getByTestId('map-filter-product').selectOption('sigmet');
    await sigmetRequest;
    await expect(page.locator('[data-testid^="map-marker-"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    await page.getByTestId('map-filter-product').selectOption('all');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
      timeout: 30_000,
    });

    // Period: the shortest window never shows more stations than "Latest".
    const before = (await markerCodes(page)).length;
    await page.getByTestId('map-filter-period').selectOption('1h');
    await expect(page.getByTestId('map-filter-period')).toHaveValue('1h');
    await expect
      .poll(async () => (await markerCodes(page)).length, { timeout: 15_000 })
      .toBeLessThanOrEqual(before);
    await page.getByTestId('map-filter-period').selectOption('latest');
    await expect
      .poll(async () => (await markerCodes(page)).length, { timeout: 15_000 })
      .toBe(before);
  });

  test('TC-BETA-MAP-005 More filters: WMO region, sub-region and a layer change the view', async ({
    page,
  }) => {
    await openMap(page);
    await page.getByTestId('map-filters-toggle').click();
    const more = page.getByTestId('map-more-filters');
    await more.locator('summary').click();
    await expect(more).toHaveAttribute('open', '');
    await expect(page.getByTestId('map-filter-wmo')).toHaveValue('IV');
    await expect(page.getByTestId('map-filter-sub')).toHaveValue('Caribbean');

    // WMO region VI (Europe) inside ICAO CAR: no station passes both.
    await page.getByTestId('map-filter-wmo').selectOption('VI');
    await expect(page.getByTestId('map-filter-sub')).toHaveValue('all');
    const subOptions = await page
      .getByTestId('map-filter-sub')
      .locator('option')
      .allTextContents();
    expect(subOptions).toEqual(['VI · Europe', 'All']);
    await expect(page.locator('[data-testid^="map-marker-"]')).toHaveCount(0, {
      timeout: 15_000,
    });
    await expect(page.getByTestId('map-verdict')).toContainText(
      'No station is below target',
    );

    // Back to IV and pick sub-region Central America: Caribbean islands leave.
    await page.getByTestId('map-filter-wmo').selectOption('IV');
    await page.getByTestId('map-filter-sub').selectOption('Caribbean');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
      timeout: 15_000,
    });
    await page.getByTestId('map-filter-sub').selectOption('Central America');
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toHaveCount(0, {
      timeout: 15_000,
    });
    await page.getByTestId('map-filter-sub').selectOption('Caribbean');

    // Layer: Temperatures on draws temperature markers, off removes them.
    const temps = page.getByTestId('map-layer-temps');
    await expect(temps).not.toBeChecked();
    const pane = page.getByTestId('map-host').locator('.leaflet-marker-pane');
    const countBefore = await pane.locator('> *').count();
    await temps.check();
    await expect(temps).toBeChecked();
    await expect
      .poll(() => pane.locator('> *').count(), { timeout: 15_000 })
      .toBeGreaterThan(countBefore);
    await temps.uncheck();
    await expect
      .poll(() => pane.locator('> *').count(), { timeout: 15_000 })
      .toBe(countBefore);

    // Layer SIGMET off: the live-map request drops sigmet from products.
    const sigmet = page.getByTestId('map-layer-sigmet');
    await expect(sigmet).toBeChecked();
    const noSigmet = page.waitForRequest(
      (request) =>
        request.url().includes('/api/v1/live-map?') &&
        !(new URL(request.url()).searchParams.get('products') ?? '').includes('sigmet'),
    );
    await sigmet.uncheck();
    await noSigmet;
    await expect(sigmet).not.toBeChecked();
  });

  test('TC-BETA-MAP-006 Colour by changes the legend and marker labels for all four metrics', async ({
    page,
  }) => {
    await openMap(page);
    const select = page.getByTestId('map-colour-by');
    await expect(select).toHaveValue('tt');
    for (const metric of ['age', 'mt', 'xsd', 'tt']) {
      await select.selectOption(metric);
      const [ok, bad, none] = LEGENDS[metric] as [string, string, string];
      await expect(page.getByTestId('map-legend-ok')).toHaveText(ok);
      await expect(page.getByTestId('map-legend-bad')).toHaveText(bad);
      await expect(page.getByTestId('map-legend-none')).toHaveText(none);
      // The name part is empty when the local airport catalog has no entry.
      const label = new RegExp(
        `^${SEEDED_OK}( [^,]+)?, ${METRIC_NAMES[metric] as string} `,
      );
      await expect(page.getByTestId(`map-marker-${SEEDED_OK}`)).toHaveAttribute(
        'aria-label',
        label,
      );
      // "Coloured by <metric>" when all are on target, else "<code> · <metric> <value>".
      await expect(page.getByTestId('map-verdict')).toContainText(
        METRIC_NAMES[metric] as string,
      );
    }
    // TAF timeliness: the seeded bad station reads 0 % in its marker name. The
    // visible value can be hidden where markers crowd (finding L5); the code stays.
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toHaveAttribute(
      'aria-label',
      /TAF timeliness 0%$/,
    );
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toContainText(
      SEEDED_BAD,
    );
  });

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
    await expect(
      panel.locator('dd .bp-tone-ok', { hasText: '100%' }).first(),
    ).toBeVisible();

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

    // Show "Below target" keeps TTPP and drops on-target TBPB.
    await page.getByTestId('map-show').selectOption('bad');
    await expect(page.getByTestId(`map-row-${SEEDED_BAD}`)).toBeVisible();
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
    await openMap(page);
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
    await expect(page.getByTestId('map-verdict')).toHaveCount(0);
    await expect(page.locator('[data-testid^="map-marker-"]')).toHaveCount(0);
    fail = false;
    await page.getByTestId('map-retry').click();
    await expect(page.getByTestId('map-error')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
      timeout: 30_000,
    });
  });
});
