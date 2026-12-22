/**
 * Beta Live map: regression checks for the adversarial review findings in a
 * real browser (keyboard markers and focus, table station buttons, metrics
 * failure verdict, no token, map width, region chip contrast, zoom buttons
 * at 390 px, address bar, Filters toggle, design fidelity of the legend and
 * the selected marker). Live-map and station-health answers are mocked so
 * the states are exact. [Corpus: ui-style §Live map] [Corpus: product §F37]
 * [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';

import { seedBetaDisplay } from './playwright-beta-auth';
import { dismissPrivacyNoticeIfPresent } from './playwright-e2e-helpers';

/** One station point place with one recent METAR. */
function stationPlace(code: string, lat: number, lng: number): Record<string, unknown> {
  return {
    place_key: code,
    product: 'metar',
    latitude: lat,
    longitude: lng,
    geometry: { kind: 'point' },
    reports: [
      {
        observed_at: new Date().toISOString(),
        tac: `METAR ${code} 181800Z 09012KT 9999 FEW022 31/24 Q1013=`,
      },
    ],
  };
}

const PLACES = [
  stationPlace('TTPP', 10.595, -61.337),
  stationPlace('TBPB', 13.074, -59.492),
  stationPlace('TNCM', 18.041, -63.109),
];

/** Health answer: TTPP below target on TAF timeliness. */
const HEALTH = {
  stations: [
    {
      icao: 'TTPP',
      tier1_dimensions: [
        { id: 'taf_timeliness', score_pct: 0, band: 'fail', denominator: 4 },
      ],
    },
  ],
};

/**
 * Serve the places and health answers, then open the Live map.
 *
 * @param page - Page
 * @param healthStatus - HTTP status of the station-health answer
 */
async function openMocked(page: Page, healthStatus = 200): Promise<void> {
  await page.route('**/api/v1/live-map?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ places: PLACES, space_weather: [] }),
    }),
  );
  await page.route('**/api/v1/station-health?**', (route) =>
    route.fulfill({
      status: healthStatus,
      contentType: 'application/json',
      body: JSON.stringify(healthStatus === 200 ? HEALTH : { detail: 'down' }),
    }),
  );
  await seedBetaDisplay(page);
  await page.goto('/live-map', { waitUntil: 'domcontentloaded' });
  await dismissPrivacyNoticeIfPresent(page);
  await expect(page.getByTestId('map-marker-TTPP')).toBeAttached({ timeout: 30_000 });
}

/** Station code of the focused element, or an empty string. */
async function focusedCode(page: Page): Promise<string> {
  return page.evaluate(
    () => document.activeElement?.getAttribute('data-station-code') ?? '',
  );
}

test.describe('Beta Live map review findings', () => {
  test.describe.configure({ timeout: 90_000 });

  test('H2 a marker selects with Enter and Space and keeps focus after redraw', async ({
    page,
  }) => {
    await openMocked(page);
    await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 15_000 });
    const tbpb = page.getByTestId('map-marker-TBPB');
    await expect(tbpb).toHaveAttribute('role', 'button');
    await tbpb.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('map-marker-TBPB')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await focusedCode(page)).toBe('TBPB');
    await page.getByTestId('map-marker-TNCM').focus();
    await page.keyboard.press(' ');
    await expect(page.getByTestId('map-marker-TNCM')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await focusedCode(page)).toBe('TNCM');
    // A mouse click also keeps focus on the marker, not the page body.
    await page.getByTestId('map-marker-TBPB').click({ force: true });
    await expect(page.getByTestId('map-marker-TBPB')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await focusedCode(page)).toBe('TBPB');
  });

  test('H2 a Stations in view station cell selects from the keyboard', async ({
    page,
  }) => {
    await openMocked(page);
    await page.getByTestId('map-stations-toggle').click();
    const pick = page.getByTestId('map-pick-TNCM');
    await pick.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('map-selected-toggle')).toBeFocused();
    await expect(page.getByTestId('map-marker-TNCM')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // L8: the address bar follows the selection.
    await expect(page).toHaveURL(/\/live-map\?station=TNCM$/);
  });

  test('M1 failed station metrics give a neutral verdict, not an all-clear', async ({
    page,
  }) => {
    await openMocked(page, 500);
    const panel = page.getByTestId('map-metrics-error');
    await expect(panel).toBeVisible({ timeout: 15_000 });
    await expect(panel).toContainText('Station metrics could not be loaded.');
    await expect(panel).toContainText('The map still shows the latest reports.');
    // Opposite state: the all-clear shows below, coloured by METAR age.
    await expect(page.getByText('No station is below target')).toHaveCount(0);
    await page.unroute('**/api/v1/station-health?**');
    await page.route('**/api/v1/station-health?**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(HEALTH),
      }),
    );
    await page.getByTestId('map-metrics-retry').click();
    await expect(page.getByTestId('map-verdict')).toContainText(
      '1 of 3 stations is below target',
    );
    // Every mocked METAR is new, so METAR age gives the all-clear.
    await page.getByTestId('map-colour-by').selectOption('age');
    await expect(page.getByText('No station is below target')).toBeVisible();
  });

  test('M9 the public map sends no Authorization header', async ({ page }) => {
    const headers: (string | undefined)[] = [];
    page.on('request', (request) => {
      if (/\/api\/v1\/(live-map|station-health)/.test(request.url())) {
        headers.push(request.headers().authorization);
      }
    });
    await openMocked(page);
    await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 15_000 });
    expect(headers.length).toBeGreaterThan(1);
    expect(headers.every((value) => value === undefined)).toBe(true);
  });

  test('M6 the map spans the panel width, at most 460 px tall', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openMocked(page);
    const sizes = await page.getByTestId('map-canvas').evaluate((panel) => {
      const box = panel.querySelector('.lmp-box') as HTMLElement;
      return {
        panel: panel.clientWidth,
        width: box.getBoundingClientRect().width,
        height: box.getBoundingClientRect().height,
      };
    });
    expect(sizes.width).toBeGreaterThan(836);
    expect(Math.abs(sizes.width - sizes.panel)).toBeLessThanOrEqual(2);
    expect(sizes.height).toBeLessThanOrEqual(461);
  });

  test('M7 the region chip text passes 4.5:1 in light, dark, hc and hcd', async ({
    page,
  }) => {
    await openMocked(page);
    for (const theme of ['', 'dark', 'hc', 'hcd']) {
      const ratio = await page.getByTestId('map-region-chip').evaluate((chip, name) => {
        if (name) {
          document.documentElement.setAttribute('data-theme', name);
        } else {
          document.documentElement.removeAttribute('data-theme');
        }
        const style = getComputedStyle(chip);
        const lum = (css: string) => {
          const [r, g, b] = (css.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
            const c = Number(v) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          }) as [number, number, number];
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const [hi, lo] = [lum(style.color), lum(style.backgroundColor)].sort(
          (a, b) => b - a,
        ) as [number, number];
        return (hi + 0.05) / (lo + 0.05);
      }, theme);
      expect(ratio, `theme ${theme || 'light'}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('L5 at 390 px the zoom buttons stay on top of every marker', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openMocked(page);
    for (const id of ['map-zoom-in', 'map-zoom-out']) {
      const hit = await page.getByTestId(id).evaluate((button) => {
        const box = button.getBoundingClientRect();
        const top = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return top === button || button.contains(top);
      });
      expect(hit, id).toBe(true);
    }
  });

  test('L9 the Filters toggle has aria-expanded and aria-controls', async ({
    page,
  }) => {
    await openMocked(page);
    const toggle = page.getByTestId('map-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('aria-controls', 'map-filters');
    await expect(page.locator('#map-filters')).toBeVisible();
  });

  test('L2 Lead-13 Colour by row is a 44 px target in the 12.25 px legend size', async ({
    page,
  }) => {
    await openMocked(page);
    const label = page.locator('.lmp-legend__by');
    const box = await label.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const sizes = await label.evaluate((node) => ({
      label: getComputedStyle(node).fontSize,
      row: getComputedStyle(node.parentElement as HTMLElement).fontSize,
    }));
    expect(sizes.label).toBe(sizes.row);
    // A click on the label text focuses the select.
    await label.click({ position: { x: 4, y: (box?.height ?? 44) / 2 } });
    await expect(page.getByTestId('map-colour-by')).toBeFocused();
  });

  test('Lead-21 the selected marker draws no outline unless it has keyboard focus', async ({
    page,
  }) => {
    await openMocked(page);
    await page.getByTestId('map-marker-TTPP').dispatchEvent('click');
    await expect(page.getByTestId('map-marker-TTPP')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByTestId('map-filters-toggle').focus();
    const outline = await page
      .locator('[data-testid="map-marker-TTPP"] .lmp-mk')
      .evaluate((node) => getComputedStyle(node).outlineStyle);
    expect(outline).toBe('none');
  });
});
