/**
 * Shared helpers of the Beta Live feed specs: open the page, read the feed
 * API and find rows.
 * [Corpus: tests] [Corpus: ui-style §Live feed]
 */
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
  type Response,
} from '@playwright/test';

import { BETA_API, seedBetaDisplay } from './playwright-beta-auth';

/** Fields of the API answer this spec reads. */
export interface FeedBody {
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
export function isFeedResponse(response: Response): boolean {
  return response.url().includes('/api/v1/live-feed') && response.status() === 200;
}

/**
 * Open the Live feed and return the API answer the page drew.
 */
export async function openFeed(page: Page, search = ''): Promise<FeedBody> {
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
export async function getFeed(
  request: APIRequestContext,
  query: string,
): Promise<FeedBody> {
  const response = await request.get(`${BETA_API}/api/v1/live-feed${query}`, {
    timeout: 90_000,
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as FeedBody;
}

/** The row of one report, by its report id. */
export function rowOf(page: Page, id: string | undefined): Locator {
  return page.locator(`[data-testid="feed-row"][data-id="${id ?? ''}"]`);
}

/** Wait for the next feed answer after an action. */
export async function nextFeed(
  page: Page,
  action: () => Promise<void>,
): Promise<FeedBody> {
  const answer = page.waitForResponse(isFeedResponse, { timeout: 60_000 });
  await action();
  return (await (await answer).json()) as FeedBody;
}
