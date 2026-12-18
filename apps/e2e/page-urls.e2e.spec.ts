/**
 * EV-page-urls-seo — one URL per page.
 *
 * Proves in a real browser that each page opens directly from its own URL
 * with its own title and canonical link, that menu clicks write the URL, that
 * Back / Forward / Reload keep the page, and that an unknown URL shows the
 * not-found page (HTTP 404 on the deployed nginx; the Vite dev server has no
 * status codes, so the status is asserted on https hosts only).
 *
 * Paths and titles come from the app's own route table. HTTP-level checks of
 * the deployed documents: `tests/live/test_page_urls_live.py`.
 *
 * [Corpus: system-spec §Page URLs] [Corpus: journeys §UJ-097]
 * [Corpus: tests TC-EV-PAGEURL-004]
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import {
  dismissPrivacyNoticeIfPresent,
  openBetaNavItem,
  openPublicConverter,
} from './playwright-e2e-helpers';

interface RouteRecord {
  view: string;
  path: string;
  title: string;
  index: boolean;
}

const routeTable = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../frontend/src/data/appRoutes.json', import.meta.url)),
    'utf8',
  ),
) as { origin: string; routes: RouteRecord[]; notFound: RouteRecord };

const ORIGIN = routeTable.origin;

/** Landed-page marker for each view that has its own URL. */
const PAGE_MARKER: Record<string, string> = {
  converter: 'app-shell-nav',
  history: 'export-sessions',
  catalog: 'lint-validation-catalog-page',
  dictionary: 'code-name-dictionary-page',
  glossary: 'annex3-glossary-page',
  visuals: 'decode-visuals-page',
  stations: 'station-health-page',
  preferences: 'preferences-page',
  results: 'results-page',
  feed: 'feed-page',
  dissemination: 'dissemination-page',
  help: 'help-page',
  profile: 'profile-page',
  privacy: 'privacy-page',
  wis2: 'wis2-page',
  login: 'login-view',
  register: 'register-view',
};

async function expectPageMeta(page: Page, route: RouteRecord): Promise<void> {
  await expect(page).toHaveTitle(route.title);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    `${ORIGIN}${route.path}`,
  );
  await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(
    route.index ? 0 : 1,
  );
}

test.describe('Page URLs', () => {
  for (const route of routeTable.routes) {
    const marker = PAGE_MARKER[route.view];
    if (!marker) {
      continue;
    }
    test(`TC-EV-PAGEURL-004 ${route.path} opens its page directly`, async ({
      page,
    }) => {
      const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await dismissPrivacyNoticeIfPresent(page);
      await expect(page.getByTestId(marker)).toBeVisible({ timeout: 20_000 });
      expect(new URL(page.url()).pathname).toBe(route.path);
      await expectPageMeta(page, route);
      // Opposite state: a page URL must never land on the not-found page.
      await expect(page.getByTestId('not-found-page')).toHaveCount(0);
    });
  }

  test('TC-EV-PAGEURL-004 menu clicks write the URL; Back, Forward, Reload keep the page', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('shell-nav-catalog').click();
    await expect(page).toHaveURL(/\/rule-catalogs$/);
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible();

    await page.getByTestId('shell-nav-dictionary').click();
    await expect(page).toHaveURL(/\/code-names$/);
    await expect(page.getByTestId('code-name-dictionary-page')).toBeVisible();
    await expect(page).toHaveTitle(/^Code names/);

    await page.goBack();
    await expect(page).toHaveURL(/\/rule-catalogs$/);
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible();
    // Opposite state: the Code names page was visible before Back.
    await expect(page.getByTestId('code-name-dictionary-page')).toHaveCount(0);

    await page.goForward();
    await expect(page).toHaveURL(/\/code-names$/);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('code-name-dictionary-page')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId('shell-nav-dictionary')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('TC-EV-PAGEURL-004 every menu item is a link to its own URL', async ({
    page,
  }) => {
    await openPublicConverter(page);
    const menuHrefs = () =>
      page
        .getByTestId('app-shell-nav')
        .getByRole('listitem')
        .getByRole('link')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    // Beta pages are out of the menu until "Show Beta features" is on.
    expect(await menuHrefs()).toEqual([
      '/',
      '/results',
      '/history',
      '/rule-catalogs',
      '/code-names',
    ]);
    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible();
    expect(await menuHrefs()).toEqual([
      '/',
      '/results',
      '/history',
      '/rule-catalogs',
      '/code-names',
      '/live-map',
      '/live-feed',
      '/station-health',
      '/dissemination',
    ]);
  });

  for (const path of ['/no-such-page', '/visuals', '/History', '/live-map/extra']) {
    test(`TC-EV-PAGEURL-005 unknown URL ${path} shows the not-found page`, async ({
      page,
      baseURL,
    }) => {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      if (baseURL?.startsWith('https:')) {
        expect(response?.status()).toBe(404);
      }
      await expect(page.getByTestId('not-found-page')).toBeVisible({ timeout: 20_000 });
      await expect(page).toHaveTitle(routeTable.notFound.title);
      await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(
        1,
      );
      expect(new URL(page.url()).pathname).toBe(path);
      // Opposite state: no page content behind the not-found message.
      await expect(page.getByTestId('decode-visuals-page')).toHaveCount(0);

      await page.getByTestId('not-found-open-convert').click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByTestId('not-found-page')).toHaveCount(0);
      await expect(page).toHaveTitle(routeTable.routes[0]!.title);
    });
  }
});
