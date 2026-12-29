import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { seedBetaDisplay } from './playwright-beta-auth';

/**
 * TC-BETA-SHOTS-001..003: full-page screenshots of the Beta pages and
 * their design states, for the owner's review against the design canvas.
 *
 * Widths 390, 820, 1280, 1440 and 1920 in the light theme; dark and high
 * contrast at 1440. Runs only when BETA_SHOTS_DIR is set (the folder the
 * files go to), against the local stack with seeded demo data.
 * [Corpus: tests] [Corpus: tech-spec TR-4]
 */

const SHOTS_DIR = process.env.BETA_SHOTS_DIR ?? '';
const WIDTHS = [390, 820, 1280, 1440, 1920] as const;

test.skip(!SHOTS_DIR, 'Set BETA_SHOTS_DIR to save the Beta page screenshots.');
test.setTimeout(600_000);

interface Shot {
  /** File name stem. */
  name: string;
  /** Path to open. */
  path: string;
  /** Test id that shows the page is ready. */
  ready: string;
  /** Steps after load. */
  prepare?: (page: Page) => Promise<void>;
}

/** Open a test id's toggle when it is closed. */
async function open(page: Page, toggle: string): Promise<void> {
  const button = page.getByTestId(toggle);
  if ((await button.getAttribute('aria-expanded')) !== 'true') {
    await button.click();
  }
}

const SHOTS: Shot[] = [
  { name: 'map', path: '/live-map', ready: 'map-page' },
  {
    name: 'map-station-table',
    path: '/live-map?station=TTPP',
    ready: 'map-page',
    prepare: async (page) => {
      await page.getByTestId('map-filters-toggle').click();
      await open(page, 'map-stations-toggle');
    },
  },
  { name: 'feed', path: '/live-feed', ready: 'feed-list' },
  {
    name: 'feed-row-open',
    path: '/live-feed',
    ready: 'feed-list',
    prepare: async (page) => {
      // Live data changes: open the newest listed report by its own id.
      const id = await page
        .getByTestId('feed-list')
        .evaluate((list) => list.querySelector('[data-id]')?.getAttribute('data-id'));
      await page
        .locator(`[data-testid="feed-row"][data-id="${id ?? ''}"]`)
        .getByTestId('feed-row-toggle')
        .click();
    },
  },
  { name: 'health', path: '/station-health', ready: 'health-table' },
  {
    name: 'health-compare',
    path: '/station-health',
    ready: 'health-table',
    prepare: async (page) => {
      for (const icao of ['TTPP', 'TAPA', 'TBPB']) {
        await page.getByTestId(`health-select-${icao}`).check();
      }
      await page.getByTestId('health-compare-open').click();
      await expect(page.getByTestId('health-compare')).toBeVisible();
    },
  },
  {
    name: 'health-action-and-definitions',
    path: '/station-health',
    ready: 'health-table',
    prepare: async (page) => {
      await open(page, 'health-act-toggle');
      await open(page, 'health-how-toggle');
    },
  },
  {
    name: 'health-audit',
    path: '/station-health',
    ready: 'health-table',
    prepare: async (page) => {
      await page.getByTestId('health-audit-open').click();
      await expect(page.getByTestId('health-audit')).toBeVisible();
    },
  },
];

/** Open one shot and save it. */
async function capture(page: Page, shot: Shot, file: string): Promise<void> {
  await page.goto(shot.path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId(shot.ready)).toBeVisible({ timeout: 45_000 });
  if (shot.prepare) {
    await shot.prepare(page);
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS_DIR, file), fullPage: true });
}

/** Run every shot for one theme and set of widths. */
async function runShots(
  page: Page,
  theme: string,
  widths: readonly number[],
): Promise<void> {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  await seedBetaDisplay(page, theme);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    for (const shot of SHOTS) {
      await capture(page, shot, `${shot.name}-${width}-${theme}.png`);
    }
  }
}

test('TC-BETA-SHOTS-001 light theme at five widths', async ({ page }) => {
  await runShots(page, 'light', WIDTHS);
});
test('TC-BETA-SHOTS-002 dark theme at 1440', async ({ page }) => {
  await runShots(page, 'dark', [1440]);
});
test('TC-BETA-SHOTS-003 high contrast at 1440', async ({ page }) => {
  await runShots(page, 'hc', [1440]);
});
