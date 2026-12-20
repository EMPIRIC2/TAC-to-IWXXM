/**
 * Beta Live feed page (`/live-feed`) end to end against the real local API:
 * freshness, verdict numbers from `last_hour`, result tabs, search, row
 * detail and its actions, Pause / Resume, "Show N older", URL presets, the
 * empty, stale, error and timeout states, and injection-like search text.
 *
 * Live data changes between runs, so the spec compares the page with the
 * API answer the page itself received. Search uses the seeded demo station
 * TTPP (`scripts/seed_beta_pages_demo.py`) when the snapshot holds it; the
 * snapshot keeps only the newest 500 reports, so live reports can push the
 * seeded ones out, and then the spec searches for a station that is there.
 *
 * [Corpus: ui-style §Live feed] [Corpus: fr FR-090..FR-097] [Corpus: api §Live feed]
 * [Corpus: tests]
 */
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Response,
} from '@playwright/test';

import { BETA_API, seedBetaDisplay } from './playwright-beta-auth';

/** Seeded station that sends METAR and TAF. */
const SEEDED = 'TTPP';

/** Station with METARs in the current snapshot (set in beforeAll). */
let searchStation = SEEDED;

/** Fields of the API answer this spec reads. */
interface FeedBody {
  computed_at: string | null;
  age_seconds: number | null;
  interval_seconds: number;
  stale: boolean;
  retention_hours: number;
  last_hour: {
    reports: number;
    stations: number;
    errors: number;
    warnings: number;
    late: number;
    capped: boolean;
  };
  counts: { all: number; err: number; warn: number; late: number };
  total: number;
  items: {
    id: string;
    station: string;
    product: string;
    tac: string;
    result: string;
  }[];
}

/** True for the page's own first-page feed request. */
function isFeedResponse(response: Response): boolean {
  return response.url().includes('/api/v1/live-feed') && response.status() === 200;
}

/**
 * Open the Live feed and return the API answer the page drew.
 */
async function openFeed(page: Page, search = ''): Promise<FeedBody> {
  await seedBetaDisplay(page);
  let answer = page.waitForResponse(isFeedResponse, { timeout: 60_000 });
  await page.goto(`/live-feed${search}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('feed-page')).toBeVisible({ timeout: 20_000 });
  const reports = page.getByTestId('feed-reports');
  const error = page.getByTestId('feed-error');
  await expect(reports.or(error)).toBeVisible({ timeout: 30_000 });
  if (await error.isVisible()) {
    // A busy local API can pass the page's 20 s timeout once (the first read
    // after a new snapshot looks up every station name); Try again recovers.
    answer = page.waitForResponse(isFeedResponse, { timeout: 60_000 });
    await page.getByTestId('feed-retry').click();
  }
  const body = (await (await answer).json()) as FeedBody;
  await expect(reports).toBeVisible({ timeout: 30_000 });
  return body;
}

/** GET the feed API with room for a slow first read after a new snapshot. */
async function getFeed(request: APIRequestContext, query: string): Promise<FeedBody> {
  const response = await request.get(`${BETA_API}/api/v1/live-feed${query}`, {
    timeout: 90_000,
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as FeedBody;
}

/** "N reports" / "1 report" as the verdict writes it. */
function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/** Wait for the next feed answer after an action. */
async function nextFeed(page: Page, action: () => Promise<void>): Promise<FeedBody> {
  const answer = page.waitForResponse(isFeedResponse, { timeout: 60_000 });
  await action();
  return (await (await answer).json()) as FeedBody;
}

test.describe('Beta Live feed', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeAll(async ({ request }) => {
    test.setTimeout(240_000);
    // A stale or missing snapshot would hide the totals verdict: take a new one.
    const probe = await getFeed(request, '?limit=1');
    if (probe.computed_at === null || probe.stale) {
      const refresh = await request.post(`${BETA_API}/api/v1/live-map/eval/refresh`, {
        timeout: 180_000,
      });
      expect(refresh.ok()).toBeTruthy();
    }
    const seeded = await getFeed(request, `?q=${SEEDED}&product=metar&limit=1`);
    if (seeded.total === 0) {
      // Search also matches place names, so a code such as EGYP finds Egypt's
      // stations too. Take a live station whose search finds only itself.
      const any = await getFeed(request, '?product=metar&limit=40');
      for (const station of new Set(any.items.map((item) => item.station))) {
        const found = await getFeed(request, `?q=${station}&limit=50`);
        if (found.items.every((item) => item.station === station)) {
          searchStation = station;
          break;
        }
      }
    }
  });

  test('TC-BETA-FEED-001 page loads with live status and snapshot age in the footer', async ({
    page,
  }) => {
    const body = await openFeed(page);
    await expect(
      page.getByRole('heading', { level: 1, name: /Live feed/ }),
    ).toBeVisible();
    await expect(page.getByTestId('feed-live-status')).toHaveText(
      /^Live · updated \d{2}:\d{2}:\d{2}$/,
    );
    await expect(page.getByTestId('feed-pause')).toHaveText('Pause');
    const footer = page.getByTestId('feed-footer');
    await expect(footer).toContainText(
      `Updated from the ${Math.floor(body.interval_seconds / 60)}-minute evaluation. Snapshot `,
    );
    await expect(footer).toContainText(/(\d+ min old|less than 1 min old)/);
    await expect(footer).toContainText(`keeps the last ${body.retention_hours} hours`);
    // Six rows first, the rest behind "Show N older".
    await expect(page.getByTestId('feed-row')).toHaveCount(
      Math.min(6, body.items.length),
    );
  });

  test('TC-BETA-FEED-002 verdict matches the API last-hour numbers', async ({
    page,
    request,
  }) => {
    const body = await openFeed(page);
    expect(body.stale).toBe(false);
    // The API asked directly gives the same snapshot numbers.
    const direct = await getFeed(request, '');
    if (direct.computed_at === body.computed_at) {
      expect(direct.last_hour).toEqual(body.last_hour);
    }
    const hour = body.last_hour;
    // A snapshot at its row cap says "at least N reports" (finding L8).
    const reports = plural(hour.reports, 'report', 'reports');
    const lead = `Last hour: ${hour.capped ? `at least ${reports}` : reports} from ${plural(
      hour.stations,
      'station',
      'stations',
    )}.`;
    const tail = hour.errors > 0 ? plural(hour.errors, 'error', 'errors') : 'No errors';
    const verdict = page.getByTestId('feed-verdict');
    await expect(verdict).toContainText(`${lead} ${tail}`);
    await expect(verdict).toContainText(`${hour.late} received late`);
    if (hour.warnings > 0) {
      await expect(verdict).toContainText(`${hour.warnings} with warnings`);
    }
    await expect(page.getByTestId('feed-show-errors')).toHaveCount(
      hour.errors > 0 ? 1 : 0,
    );
    await expect(page.getByTestId('feed-count')).toHaveText(
      `Showing ${Math.min(6, body.items.length)} of ${body.total}`,
    );
  });

  test('TC-BETA-FEED-003 tabs All, Errors, Warnings and Late change rows and counts', async ({
    page,
  }) => {
    const body = await openFeed(page);
    await expect(page.getByTestId('feed-tab-all')).toHaveText('All');
    await expect(page.getByTestId('feed-tab-all')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('feed-tab-err')).toHaveText(
      `Errors (${body.counts.err})`,
    );
    await expect(page.getByTestId('feed-tab-warn')).toHaveText(
      `Warnings (${body.counts.warn})`,
    );
    await expect(page.getByTestId('feed-tab-late')).toHaveText(
      `Late (${body.counts.late})`,
    );

    const tabs: [string, string][] = [
      ['err', 'err'],
      ['warn', 'warn'],
      ['late', 'late'],
    ];
    for (const [tab, result] of tabs) {
      const answer = await nextFeed(page, () =>
        page.getByTestId(`feed-tab-${tab}`).click(),
      );
      await expect(page.getByTestId(`feed-tab-${tab}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(page.getByTestId('feed-tab-all')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      const shown = Math.min(6, answer.items.length);
      await expect(page.getByTestId('feed-count')).toHaveText(
        `Showing ${shown} of ${answer.total}`,
      );
      const rows = page.getByTestId('feed-row');
      await expect(rows).toHaveCount(shown);
      if (result === 'late') {
        await expect(rows.getByTestId('feed-row-late')).toHaveCount(shown);
      } else {
        for (const value of await rows.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-result')),
        )) {
          expect(value).toBe(result);
        }
      }
      if (shown === 0) {
        await expect(page.getByTestId('feed-empty')).toHaveText(
          'No reports match these filters.',
        );
      }
    }
    const all = await nextFeed(page, () => page.getByTestId('feed-tab-all').click());
    await expect(page.getByTestId('feed-count')).toHaveText(
      `Showing ${Math.min(6, all.items.length)} of ${all.total}`,
    );
  });

  test('TC-BETA-FEED-004 search for an ICAO keeps only that station', async ({
    page,
  }) => {
    await openFeed(page);
    const answer = await nextFeed(page, () =>
      page.getByTestId('feed-search').fill(searchStation),
    );
    expect(answer.total).toBeGreaterThan(0);
    const rows = page.getByTestId('feed-row');
    await expect(rows.first()).toBeVisible();
    await expect(page.getByTestId('feed-count')).toHaveText(
      `Showing ${Math.min(6, answer.items.length)} of ${answer.total}`,
    );
    const stations = await rows
      .getByTestId('feed-row-toggle')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent ?? ''));
    for (const text of stations) {
      expect(text).toContain(searchStation);
    }
  });

  test('TC-BETA-FEED-005 a row opens with TAC, note and delay; Copy TAC shows a status', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const body = await openFeed(page);
    const first = body.items[0];
    expect(first).toBeDefined();
    const row = page.getByTestId('feed-row').first();
    const toggle = row.getByTestId('feed-row-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(row.getByTestId('feed-row-tac')).toHaveText(first?.tac ?? '');
    await expect(row.getByTestId('feed-row-note')).toHaveText(
      /^(Converted with no notes\.|Converted\. .+|Not converted\..*)/,
    );
    await expect(row.getByTestId('feed-row-delay')).toHaveText(
      /(Received \d+ minutes? (after|before) |received time is not known|No timing window)/,
    );
    await row.getByTestId('feed-copy-tac').click();
    await expect(row.getByTestId('feed-copy-status')).toHaveText('Report text copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first?.tac);
    // Closing the row hides the detail again.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(row.getByTestId('feed-row-detail')).toHaveCount(0);
  });

  test('TC-BETA-FEED-006 Open in Results and Station health navigate', async ({
    page,
  }) => {
    const body = await openFeed(page);
    const first = body.items[0];
    await page.getByTestId('feed-row-toggle').first().click();
    await page.getByTestId('feed-open-results').click();
    await expect(page).toHaveURL(/\/results$/);
    await expect(page.getByTestId('results-page')).toBeVisible({ timeout: 20_000 });

    await openFeed(page);
    await page.getByTestId('feed-row-toggle').first().click();
    await page.getByTestId('feed-station-health').click();
    await expect(page).toHaveURL(
      new RegExp(`/station-health\\?station=${first?.station ?? '[A-Z0-9]{4}'}$`),
    );
  });

  test('TC-BETA-FEED-007 Pause shows Paused and Resume goes live again', async ({
    page,
  }) => {
    await openFeed(page);
    const status = page.getByTestId('feed-live-status');
    const pause = page.getByTestId('feed-pause');
    await pause.click();
    await expect(status).toHaveText(/^Paused · /);
    await expect(status).toHaveAttribute('data-paused', 'true');
    await expect(pause).toHaveText('Resume');
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await pause.click();
    await expect(status).toHaveText(/^Live · updated \d{2}:\d{2}:\d{2}$/);
    await expect(pause).toHaveText('Pause');
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
  });

  test('TC-BETA-FEED-008 Show N older reveals the page, then loads the next one', async ({
    page,
  }) => {
    const body = await openFeed(page);
    test.skip(body.total <= 6, 'Fewer than seven reports in the snapshot');
    const rows = page.getByTestId('feed-row');
    await expect(rows).toHaveCount(6);
    const older = page.getByTestId('feed-show-older');
    const hidden = body.items.length - 6;
    await expect(older).toHaveText(`Show ${hidden} older`);
    await older.click();
    await expect(rows).toHaveCount(body.items.length);
    await expect(page.getByTestId('feed-count')).toHaveText(
      `Showing ${body.items.length} of ${body.total}`,
    );
    const remote = Math.min(50, body.total - body.items.length);
    if (remote > 0) {
      await expect(older).toHaveText(`Show ${remote} older`);
      const next = page.waitForResponse(
        (response) => isFeedResponse(response) && response.url().includes('offset=50'),
      );
      await older.click();
      await next;
      await expect(rows).toHaveCount(body.items.length + remote);
    } else {
      await expect(older).toHaveCount(0);
    }
  });

  test('TC-BETA-FEED-009 ?station= and ?product= preset the search and type filter', async ({
    page,
  }) => {
    const body = await openFeed(page, `?station=${searchStation}&product=METAR`);
    await expect(page.getByTestId('feed-search')).toHaveValue(searchStation);
    await expect(page.getByTestId('feed-product-clear')).toHaveText('Type: METAR');
    expect(body.total).toBeGreaterThan(0);
    for (const item of body.items) {
      expect(item.station).toBe(searchStation);
      expect(item.product).toBe('METAR');
    }
    await expect(page.getByTestId('feed-row').first()).toContainText(searchStation);
    // Clearing the type filter widens the list to TAFs too.
    const wider = await nextFeed(page, () =>
      page.getByTestId('feed-product-clear').click(),
    );
    await expect(page.getByTestId('feed-product-clear')).toHaveCount(0);
    expect(wider.total).toBeGreaterThanOrEqual(body.total);
  });

  test('TC-BETA-FEED-010 a search that matches nothing shows the empty line', async ({
    page,
  }) => {
    await openFeed(page);
    const answer = await nextFeed(page, () =>
      page.getByTestId('feed-search').fill('ZZZZ9'),
    );
    expect(answer.total).toBe(0);
    await expect(page.getByTestId('feed-empty')).toHaveText(
      'No reports match these filters.',
    );
    await expect(page.getByTestId('feed-row')).toHaveCount(0);
    await expect(page.getByTestId('feed-count')).toHaveText('Showing 0 of 0');
  });

  test('TC-BETA-FEED-011 a stale snapshot shows the stale verdict', async ({
    page,
  }) => {
    const computedAt = new Date(Date.now() - 3 * 3600_000).toISOString();
    await page.route('**/api/v1/live-feed?**', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as FeedBody;
      await route.fulfill({
        response,
        json: { ...body, computed_at: computedAt, age_seconds: 3 * 3600, stale: true },
      });
    });
    await openFeed(page);
    const verdict = page.getByTestId('feed-verdict');
    await expect(verdict).toContainText('The feed has not updated for 180 min');
    await expect(verdict).toContainText('The reports below can be out of date.');
    await expect(verdict).toHaveAttribute('data-tone', 'warn');
    await expect(page.getByTestId('feed-footer')).toContainText('180 min old');
    // Opposite state: no totals verdict while stale.
    await expect(verdict).not.toContainText('Last hour:');
  });

  test('TC-BETA-FEED-012 API error shows the error state and Try again recovers', async ({
    page,
  }) => {
    let fail = true;
    await page.route('**/api/v1/live-feed?**', async (route) => {
      if (fail) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await seedBetaDisplay(page);
    await page.goto('/live-feed', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('feed-error')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('feed-reports')).toHaveCount(0);
    fail = false;
    await page.getByTestId('feed-retry').click();
    await expect(page.getByTestId('feed-reports')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('feed-error')).toHaveCount(0);
  });

  test('TC-BETA-FEED-013 an API that does not answer ends in the error state', async ({
    page,
  }) => {
    // Hold every request: the page's own timeout must end the wait.
    await page.route('**/api/v1/live-feed?**', () => undefined);
    await seedBetaDisplay(page);
    await page.goto('/live-feed', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('feed-loading')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('feed-error')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('feed-retry')).toBeVisible();
  });

  test('TC-BETA-FEED-014 injection-like search text never runs and never breaks the page', async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await openFeed(page);
    const search = page.getByTestId('feed-search');
    for (const text of ['<script>alert(1)</script>', "' OR 1=1 --"]) {
      const answer = page.waitForResponse(
        (response) => response.url().includes('/api/v1/live-feed'),
        { timeout: 30_000 },
      );
      await search.fill(text);
      // The page strips what the API refuses (letters, digits and spaces
      // only) before it sends, so the answer is 200, not 422 (finding M8).
      const response = await answer;
      expect(response.status()).toBe(200);
      const sent = new URL(response.url()).searchParams.get('q') ?? '';
      expect(sent).toMatch(/^[A-Za-z0-9 ]*$/);
      await expect(search).toHaveValue(text);
      await expect(page.getByTestId('feed-search-hint')).toBeVisible();
      await expect(
        page.getByTestId('feed-empty').or(page.getByTestId('feed-row').first()),
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId('feed-page')).toBeVisible();
      await expect(page.locator('script', { hasText: 'alert(1)' })).toHaveCount(0);
    }
    expect(dialogs).toEqual([]);
    // Clearing the box brings the reports back.
    await nextFeed(page, () => search.fill(''));
    await expect(page.getByTestId('feed-row').first()).toBeVisible({ timeout: 15_000 });
  });
});
