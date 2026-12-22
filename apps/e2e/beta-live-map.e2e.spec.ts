/**
 * Beta Live map page (`/live-map`) end to end against the real local API:
 * head and freshness, Beta notice, filters and Colour by. Selection, tables,
 * keyboard and errors are in `beta-live-map-stations.e2e.spec.ts`.
 *
 * Live data changes between runs, so the spec asserts structure and uses the
 * seeded demo stations for exact values.
 *
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: api §Live map]
 * [Corpus: product §F37] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';

import {
  SEEDED_BAD,
  SEEDED_OK,
  markerCodes,
  openMap,
  openMapPage,
} from './beta-live-map-helpers';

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

test.describe('Beta Live map', () => {
  // Live data and Leaflet repaints are slow on a laptop; filters chain several loads.
  test.describe.configure({ timeout: 120_000 });

  test('TC-BETA-MAP-001 page loads with the Beta tag and a real updated time', async ({
    page,
  }) => {
    await openMap(page);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Live map Beta', exact: true }),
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
    await openMapPage(page);
    const notice = page.getByTestId('map-beta-notice');
    await expect(notice).not.toHaveAttribute('open', /.*/);
    await notice.locator('summary').click();
    await expect(notice).toHaveAttribute('open', '');
    await expect(notice).toContainText('Station details and the stations table');
    // Opposite state: the notice text above is visible; only owner to-dos are gone.
    await expect(notice).not.toContainText('[Confirm');
  });

  test('TC-BETA-MAP-003 Filters toggle opens and closes the panel', async ({
    page,
  }) => {
    await openMapPage(page);
    const toggle = page.getByTestId('map-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Opposite state: the panel is visible while the toggle is open.
    await expect(page.getByTestId('map-filters')).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('map-filters')).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Opposite state: the panel is visible while the toggle is open.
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
    // Opposite state: EGLL was on the map with EUR/NAT above.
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
});
