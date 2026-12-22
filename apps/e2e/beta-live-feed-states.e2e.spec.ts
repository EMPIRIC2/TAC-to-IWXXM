/**
 * Beta Live feed page (`/live-feed`): stale snapshot, API error, API timeout
 * and injection-like search text. The main spec is
 * `beta-live-feed.e2e.spec.ts`.
 *
 * [Corpus: ui-style §Live feed] [Corpus: fr FR-090..FR-097] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';

import { nextFeed, openFeed, type FeedBody } from './beta-live-feed-helpers';
import { seedBetaDisplay } from './playwright-beta-auth';

test.describe('Beta Live feed', () => {
  test.describe.configure({ timeout: 90_000 });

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
    // Opposite state: the reports show after Try again, below.
    await expect(page.getByTestId('feed-reports')).toHaveCount(0);
    fail = false;
    await page.getByTestId('feed-retry').click();
    await expect(page.getByTestId('feed-reports')).toBeVisible({ timeout: 30_000 });
    // Opposite state: the error was visible before Try again.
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
    // Opposite state: an inert script with the payload is found by this locator.
    // XPath, because Playwright's `hasText` never matches text inside a script.
    const injected = page.locator('xpath=//script[contains(., "alert(1)")]');
    await page.evaluate(() => {
      const probe = document.createElement('script');
      probe.type = 'text/plain';
      probe.id = 'e2e-script-probe';
      probe.textContent = 'alert(1)';
      document.body.append(probe);
    });
    await expect(injected).toHaveCount(1);
    await page.evaluate(() => document.getElementById('e2e-script-probe')?.remove());
    await expect(injected).toHaveCount(0);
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
      const found = (await response.json()) as FeedBody;
      if (found.items.length === 0) {
        await expect(page.getByTestId('feed-empty')).toBeVisible({ timeout: 15_000 });
      } else {
        await expect(page.getByTestId('feed-row')).toHaveCount(
          Math.min(6, found.items.length),
          { timeout: 15_000 },
        );
      }
      await expect(page.getByTestId('feed-page')).toBeVisible();
      // Opposite state: the probe script above was found by this locator.
      await expect(injected).toHaveCount(0);
    }
    expect(dialogs).toEqual([]);
    // Clearing the box brings the reports back.
    const back = await nextFeed(page, () => search.fill(''));
    expect(back.items.length).toBeGreaterThan(0);
    await expect(page.getByTestId('feed-row')).toHaveCount(
      Math.min(6, back.items.length),
      { timeout: 15_000 },
    );
  });
});
