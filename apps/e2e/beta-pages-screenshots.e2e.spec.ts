import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import {
  BETA_API,
  betaAuthAvailable,
  seedBetaDisplay,
  signInBeta,
} from './playwright-beta-auth';

/**
 * TC-BETA-SHOTS-001..003: full-page screenshots of the five Beta pages and
 * their design states, for the owner's review against the design canvas.
 *
 * Widths 390, 820, 1280, 1440 and 1920 in the light theme; dark and high
 * contrast at 1440. Runs only when BETA_SHOTS_DIR is set (the folder the
 * files go to), against the local stack with seeded demo data.
 * [Corpus: tests] [Corpus: tech-spec TR-4]
 */

const SHOTS_DIR = process.env.BETA_SHOTS_DIR ?? '';
const WIDTHS = [390, 820, 1280, 1440, 1920] as const;
const METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';
const TAF =
  'TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020 TEMPO 1118/1122 5000 SHRA BKN015=';

test.skip(!SHOTS_DIR, 'Set BETA_SHOTS_DIR to save the Beta page screenshots.');
test.skip(!betaAuthAvailable(), 'Local test signing key missing.');
test.setTimeout(600_000);

interface Shot {
  /** File name stem. */
  name: string;
  /** Path to open. */
  path: string;
  /** Test id that shows the page is ready. */
  ready: string;
  /** Needs a signed-in operator with reports. */
  signedIn?: boolean;
  /** Steps after load. */
  prepare?: (page: Page) => Promise<void>;
}

/** Call the local API. */
async function api(
  request: APIRequestContext,
  method: 'POST' | 'PATCH',
  apiPath: string,
  token: string,
  data: unknown,
) {
  const response = await request.fetch(`${BETA_API}/api/v1${apiPath}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
    timeout: 30_000,
  });
  expect(response.ok(), await response.text()).toBe(true);
}

/** Give a new operator reports, TTPP defaults and a WIS2 setup. */
async function seedOperator(request: APIRequestContext, token: string): Promise<void> {
  await api(request, 'POST', '/work-sessions', token, {
    product: 'METAR',
    title: 'Screenshots',
    manual_tac: `${METAR}\n${TAF}`,
    status: 'finished',
    converted_results: [
      { tac_input: METAR, iwxxm_xml: '<iwxxm:METAR/>', ok: true },
      { tac_input: TAF, iwxxm_xml: '<iwxxm:TAF/>', ok: true },
    ],
  });
  await api(request, 'PATCH', '/dissemination/station-defaults/TTPP', token, {
    metar_ttaaii: 'SATD31',
    taf_ttaaii: 'FTTD31',
    cccc: 'TTPP',
  });
  await api(request, 'POST', '/dissemination/contacts', token, {
    name: 'RTH Washington',
    channel: 'edis',
    address: 'edis@example.org',
    products: ['METAR', 'TAF'],
  });
  await api(request, 'PATCH', '/wis2-setup', token, {
    centre_name: 'Trinidad and Tobago Meteorological Service',
    country: 'Trinidad and Tobago',
    centre_id: 'tt-ttms',
    contact_email: 'wis2@example.org',
    publish: { products: ['metar_speci', 'taf'], format: 'iwxxm_tac', stations: 'all' },
    catalogue: {
      title: 'Aviation weather reports, Trinidad and Tobago',
      data_policy: 'recommended',
      description: 'METAR, SPECI and TAF for airports in Trinidad and Tobago.',
    },
  });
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
  { name: 'dissem-locked', path: '/dissemination', ready: 'dissem-locked' },
  {
    name: 'dissem',
    path: '/dissemination',
    ready: 'dissem-steps',
    signedIn: true,
    prepare: async (page) => {
      await page.getByTestId('dissem-next-2').click();
      await expect(page.getByTestId('dissem-heading-preview')).toBeVisible();
    },
  },
  {
    name: 'dissem-confirm',
    path: '/dissemination?preview=confirm',
    ready: 'dissem-confirm',
    signedIn: true,
  },
  {
    name: 'dissem-sent',
    path: '/dissemination?preview=sent',
    ready: 'dissem-sent',
    signedIn: true,
  },
  { name: 'wis2-locked', path: '/wis2-setup', ready: 'wis2-locked' },
  { name: 'wis2', path: '/wis2-setup', ready: 'wis2-verdict', signedIn: true },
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
  request: APIRequestContext,
  theme: string,
  widths: readonly number[],
  signedIn: boolean,
): Promise<void> {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  await seedBetaDisplay(page, theme);
  if (signedIn) {
    const token = await signInBeta(page, randomUUID());
    await seedOperator(request, token);
  }
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    for (const shot of SHOTS.filter((s) => Boolean(s.signedIn) === signedIn)) {
      await capture(page, shot, `${shot.name}-${width}-${theme}.png`);
    }
  }
}

for (const signedIn of [false, true]) {
  const who = signedIn ? 'signed in' : 'guest';
  test(`TC-BETA-SHOTS-001 light theme at five widths (${who})`, async ({
    page,
    request,
  }) => {
    await runShots(page, request, 'light', WIDTHS, signedIn);
  });
  test(`TC-BETA-SHOTS-002 dark theme at 1440 (${who})`, async ({ page, request }) => {
    await runShots(page, request, 'dark', [1440], signedIn);
  });
  test(`TC-BETA-SHOTS-003 high contrast at 1440 (${who})`, async ({
    page,
    request,
  }) => {
    await runShots(page, request, 'hc', [1440], signedIn);
  });
}
