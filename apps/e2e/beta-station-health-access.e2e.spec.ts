/**
 * Beta Station health page (`/station-health`), access, end to end against
 * the real local API: the API error state, API auth and body limits, keyboard
 * sort, page width, `?station=` on reload, and hit areas.
 *
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: product §F39] [Corpus: tests]
 */
import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { BAD, openHealth, sortHeader } from './beta-station-health-helpers';
import {
  betaApi,
  betaAuthAvailable,
  mintBetaToken,
  seedBetaDisplay,
} from './playwright-beta-auth';

test.describe('Beta Station health', () => {
  // The 30-day overview and the date inputs are slow on a busy dev machine.
  test.describe.configure({ timeout: 120_000 });

  test('TC-BETA-HEALTH-018 API error shows Try again, which recovers', async ({
    page,
  }) => {
    await seedBetaDisplay(page);
    await page.route('**/api/v1/station-health/overview**', (route) => route.abort());
    await page.goto('/station-health', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('health-error')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('health-error-text')).toHaveText(
      'Could not load this data. Check your connection and try again.',
    );
    await page.unroute('**/api/v1/station-health/overview**');
    await page.getByTestId('health-retry').click();
    // Opposite state: the error was visible while the API failed.
    await expect(page.getByTestId('health-error')).toHaveCount(0);
    await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible({
      timeout: 30_000,
    });
  });

  test('TC-BETA-HEALTH-019 API writes need sign-in; oversized bodies get 413', async ({
    request,
  }) => {
    const id = randomUUID();
    const writes: [Parameters<typeof betaApi>[1], string, unknown][] = [
      [
        'POST',
        '/station-health/incidents',
        {
          icao: BAD,
          metric_id: 'taf_timeliness',
          title: 'x',
          detail: '',
          corrective_action: '',
        },
      ],
      ['PATCH', `/station-health/incidents/${id}`, { status: 'closed' }],
      [
        'PATCH',
        `/station-health/schedules/${BAD}`,
        {
          metar_interval_minutes: 60,
          operating: 'F',
          operating_hours_utc: null,
          taf_type_hours: 24,
        },
      ],
      ['DELETE', `/station-health/schedules/${BAD}`, undefined],
    ];
    for (const [method, apiPath, data] of writes) {
      const response = await betaApi(request, method, apiPath, { data });
      expect(response.status(), `${method} ${apiPath}`).toBe(401);
    }
    test.skip(!betaAuthAvailable(), 'Local test signing key is missing');
    const token = mintBetaToken(randomUUID());
    const big = await betaApi(request, 'POST', '/station-health/incidents', {
      token,
      data: {
        icao: BAD,
        metric_id: 'taf_timeliness',
        title: 'Oversized',
        detail: 'x'.repeat(20 * 1024),
        corrective_action: '',
      },
    });
    expect(big.status()).toBe(413);
  });

  test('TC-BETA-HEALTH-020 keyboard only: Tab to a sort button and press Enter', async ({
    page,
  }) => {
    await openHealth(page);
    await page.getByTestId('health-search').focus();
    let found = false;
    for (let i = 0; i < 40 && !found; i += 1) {
      await page.keyboard.press('Tab');
      found = await page
        .getByTestId('health-sort-icao')
        .evaluate((el) => el === document.activeElement);
    }
    expect(found).toBe(true);
    await page.keyboard.press('Enter');
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'ascending');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('health-sort-wmo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sortHeader(page, 'wmo')).toHaveAttribute('aria-sort', 'ascending');
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'none');
  });

  test('TC-BETA-HEALTH-021 M5: the page never scrolls sideways (390px, and 820px with large text)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHealth(page);
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await sideways()).toBeLessThanOrEqual(0);
    const box = page.getByTestId('health-table').locator('xpath=..');
    expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.getByTestId(`health-station-${BAD}`).click();
    await expect(page.getByTestId('health-compare')).toBeVisible();
    expect(await sideways()).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '22.4px';
    });
    expect(await sideways()).toBeLessThanOrEqual(0);
  });

  test('TC-BETA-HEALTH-022 L8: viewing a station writes ?station= and reload keeps it', async ({
    page,
  }) => {
    await openHealth(page);
    await page.getByTestId(`health-station-${BAD}`).click();
    await expect(page).toHaveURL(new RegExp(`/station-health\\?station=${BAD}$`));
    await expect(page.getByTestId('health-compare-title')).toBeFocused();
    await page.reload({ waitUntil: 'domcontentloaded' });
    // The overview loads again, so wait as long as openHealth does.
    await expect(page.getByTestId('health-compare-title')).toContainText(`${BAD} · `, {
      timeout: 30_000,
    });
    await page.getByTestId('health-compare-close').click();
    await expect(page).toHaveURL(/\/station-health$/);
  });

  test('TC-BETA-HEALTH-023 L2: sort and station buttons have a 44px hit area', async ({
    page,
  }) => {
    await openHealth(page);
    for (const id of ['health-sort-icao', `health-station-${BAD}`]) {
      const h = await page
        .getByTestId(id)
        .evaluate((el) => el.getBoundingClientRect().height);
      // Sub-pixel layout can give 43.99997 for a 44px box.
      expect(Math.round(h)).toBeGreaterThanOrEqual(44);
    }
  });
});
