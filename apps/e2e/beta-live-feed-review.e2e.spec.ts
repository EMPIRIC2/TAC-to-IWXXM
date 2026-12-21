/**
 * Beta Live feed: regression checks for the adversarial review findings in
 * a real browser (422 keeps the toolbar, URL presets, no token, odd JSON,
 * long strings, unknown times, "Not updating", focus after "Show N older",
 * counts, the outline Pause button, late delays, encoded links). The feed
 * API is mocked so every state is exact. [Corpus: ui-style] [Corpus: api]
 * [Corpus: fr FR-090..FR-097] [Corpus: tests]
 */
import { expect, test, type Page, type Route } from '@playwright/test';

import { seedBetaDisplay } from './playwright-beta-auth';
import { dismissPrivacyNoticeIfPresent } from './playwright-e2e-helpers';

/** One feed report with overrides. */
function item(id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    time: '18:04',
    observed_at: '2026-12-18T18:00:00Z',
    received_at: '2026-12-18T18:04:00Z',
    station: 'TTPP',
    place: 'Piarco, Trinidad and Tobago',
    product: 'METAR',
    tac: 'METAR TTPP 181800Z 09012KT 9999 FEW022 31/24 Q1013=',
    result: 'ok',
    warning_count: 0,
    late: false,
    delay_minutes: 4,
    delay_basis: 'observation',
    issues: [],
    ...over,
  };
}

/** One feed answer with overrides. */
function feed(over: Record<string, unknown> = {}): Record<string, unknown> {
  const items = (over.items as unknown[] | undefined) ?? [item('a')];
  return {
    computed_at: new Date().toISOString(),
    age_seconds: 60,
    interval_seconds: 900,
    stale: false,
    retention_hours: 24,
    last_hour: {
      reports: 1,
      stations: 1,
      errors: 0,
      warnings: 0,
      late: 0,
      capped: false,
    },
    counts: { all: items.length, err: 0, warn: 0, late: 0 },
    total: items.length,
    items,
    ...over,
  };
}

/** Answer every feed request with this handler. */
async function serve(
  page: Page,
  handler: (route: Route) => Promise<void> | void,
): Promise<void> {
  await page.unroute('**/api/v1/live-feed**');
  await page.route('**/api/v1/live-feed**', handler);
}

/** Answer with JSON. */
function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

/** Open the feed page. */
async function open(page: Page, search = ''): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto(`/live-feed${search}`, { waitUntil: 'domcontentloaded' });
  await dismissPrivacyNoticeIfPresent(page);
  await expect(page.getByTestId('feed-page')).toBeVisible({ timeout: 20_000 });
}

test.describe('Beta Live feed review findings', () => {
  test.describe.configure({ timeout: 90_000 });

  test('M8 a 422 keeps the search box and Clear filters recovers', async ({ page }) => {
    await serve(page, (route) =>
      json(route, { detail: [{ msg: 'Input should be a valid product' }] }, 422),
    );
    await open(page, '?station=TTPP&product=TAF');
    const invalid = page.getByTestId('feed-invalid');
    await expect(invalid).toContainText(
      'These filters are not valid: Input should be a valid product',
    );
    await expect(page.getByTestId('feed-search')).toBeVisible();
    await expect(page.getByTestId('feed-product-clear')).toBeVisible();
    // Opposite state: a 500 shows feed-error at the end of this test.
    await expect(page.getByTestId('feed-error')).toHaveCount(0);
    await serve(page, (route) => json(route, feed()));
    await page.getByTestId('feed-clear-filters').click();
    await expect(page.getByTestId('feed-row')).toHaveCount(1);
    await expect(page.getByTestId('feed-search')).toHaveValue('');
    // Opposite state: the type filter was visible before Clear filters.
    await expect(page.getByTestId('feed-product-clear')).toHaveCount(0);
    // A server error, unlike a 422, does show the error state.
    await serve(page, (route) => json(route, { detail: 'error' }, 500));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('feed-error')).toBeVisible({ timeout: 30_000 });
  });

  test('M8 bad ?product= and a long ?station= are dropped, not sent', async ({
    page,
  }) => {
    const urls: string[] = [];
    await serve(page, (route) => {
      urls.push(route.request().url());
      return json(route, feed());
    });
    await open(page, `?product=BOGUS&station=${'A'.repeat(40)}`);
    await expect(page.getByTestId('feed-row')).toHaveCount(1);
    await expect(page.getByTestId('feed-search')).toHaveValue('');
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      const params = new URL(url).searchParams;
      expect(params.has('product')).toBe(false);
      expect(params.has('q')).toBe(false);
    }
  });

  test('M9 the public feed sends no Authorization header', async ({ page }) => {
    const auth: (string | undefined)[] = [];
    await serve(page, (route) => {
      auth.push(route.request().headers().authorization);
      return json(route, feed());
    });
    await open(page);
    await expect(page.getByTestId('feed-row')).toHaveCount(1);
    expect(auth.length).toBeGreaterThan(0);
    expect(auth.every((value) => value === undefined)).toBe(true);
  });

  test('M10 L6 odd JSON draws safely and an unknown time shows a dash', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await serve(page, (route) =>
      json(route, {
        computed_at: null,
        last_hour: null,
        counts: null,
        items: [
          { id: 'a', time: null, station: null, issues: null },
          { id: 'b', time: 'not-a-date', station: 'TBPB' },
          null,
        ],
      }),
    );
    await open(page);
    await expect(page.getByTestId('feed-row')).toHaveCount(3);
    const times = page.getByTestId('feed-row-time');
    await expect(times.nth(0)).toHaveText('—time unknown');
    await expect(times.nth(1)).toHaveText('—time unknown');
    await expect(page.getByTestId('feed-verdict')).toContainText(
      'No evaluation has run yet',
    );
    expect(errors).toEqual([]);
  });

  test('L4 long unbroken text stays inside the page', async ({ page }) => {
    const long = 'X'.repeat(4000);
    await serve(page, (route) =>
      json(
        route,
        feed({
          items: [
            item('a', { result: 'err', issues: [long], tac: long, station: long }),
          ],
        }),
      ),
    );
    await open(page);
    await page.getByTestId('feed-row-toggle').click();
    await expect(page.getByTestId('feed-row-note')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('L7 the status says Not updating while the last poll failed', async ({
    page,
  }) => {
    await page.clock.install();
    let fail = false;
    await serve(page, (route) =>
      fail ? json(route, { detail: 'down' }, 500) : json(route, feed()),
    );
    await open(page);
    const status = page.getByTestId('feed-live-status');
    await expect(status).toContainText('Live · updated');
    fail = true;
    await page.clock.fastForward(61_000);
    await expect(status).toHaveText('Not updating');
    await expect(status).toHaveAttribute('data-failed', 'true');
    fail = false;
    await page.clock.fastForward(61_000);
    await expect(status).toContainText('Live · updated');
  });

  test('L1 Lead-6 Show N older focuses the first new row and counts agree', async ({
    page,
  }) => {
    const items = Array.from({ length: 50 }, (_, i) => item(`r${i}`));
    await serve(page, (route) => json(route, feed({ items, total: 500 })));
    await open(page);
    await expect(page.getByTestId('feed-count')).toHaveText('Showing 6 of 500');
    const more = page.getByTestId('feed-show-older');
    await expect(more).toHaveText('Show 44 older');
    await more.click();
    await expect(page.getByTestId('feed-count')).toHaveText('Showing 50 of 500');
    await expect(page.getByTestId('feed-row-toggle').nth(6)).toBeFocused();
    await expect(more).toHaveText('Show 50 older');
  });

  test('Lead-14 Pause and Resume keep the outline look, hovered too', async ({
    page,
  }) => {
    await serve(page, (route) => json(route, feed()));
    await open(page);
    const button = page.getByTestId('feed-pause');
    const card = await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('.bp-panel') as Element)
          .backgroundColor,
    );
    await button.hover();
    await expect(button).toHaveCSS('background-color', card);
    await button.click();
    await expect(button).toHaveText('Resume');
    await button.hover();
    await expect(button).toHaveCSS('background-color', card);
  });

  test('Lead-7 a late row never shows a delay inside its window', async ({ page }) => {
    await serve(page, (route) =>
      json(route, feed({ items: [item('a', { late: true, delay_minutes: 6.04 })] })),
    );
    await open(page);
    await page.getByTestId('feed-row-toggle').click();
    await expect(page.getByTestId('feed-row-delay')).toContainText(
      'Received 6.1 minutes after observation time',
    );
  });

  test('L12 Station health links encode the station code', async ({ page }) => {
    await serve(page, (route) =>
      json(route, feed({ items: [item('a', { station: 'T&P?' })] })),
    );
    await open(page);
    await page.getByTestId('feed-row-toggle').click();
    await page.getByTestId('feed-station-health').click();
    await expect(page).toHaveURL(/\/station-health\?station=T%26P%3F$/);
  });
});
