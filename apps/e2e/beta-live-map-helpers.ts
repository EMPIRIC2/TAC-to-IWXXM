/**
 * Shared helpers for the Beta Live map specs (`beta-live-map.e2e.spec.ts` and
 * `beta-live-map-stations.e2e.spec.ts`).
 *
 * Exact values come from the seeded demo stations
 * (`scripts/seed_beta_pages_demo.py`): TTPP has TAF timeliness 0 %.
 *
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: api §Live map]
 * [Corpus: product §F37] [Corpus: tests]
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { seedBetaDisplay } from './playwright-beta-auth';

/** Seeded station with TAF timeliness 0 %. */
export const SEEDED_BAD = 'TTPP';
/** Seeded station on target for every metric. */
export const SEEDED_OK = 'TBPB';

/** Hosted sites (staging) show real reports and never hold the demo stations. */
export const HOSTED = (process.env.PLAYWRIGHT_BASE_URL ?? '').startsWith('https:');

/**
 * Open the Live map with Beta features on, whatever stations it holds.
 */
export async function openMapPage(page: Page, path = '/live-map'): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('map-page')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('map-verdict')).toBeVisible({ timeout: 30_000 });
}

/**
 * Open the Live map and wait for the demo stations. Skips on a hosted site:
 * the exact values need the seed. TC-BETA-MAP-013 covers real stations there.
 */
export async function openMap(page: Page, path = '/live-map'): Promise<void> {
  test.skip(HOSTED, 'Needs the demo stations, which hosted sites do not have');
  await openMapPage(page, path);
  await expect(page.getByTestId(`map-marker-${SEEDED_BAD}`)).toBeAttached({
    timeout: 30_000,
  });
}

/** Leaflet marker click (markers can overlap, so fire the DOM event). */
export async function clickMarker(page: Page, code: string): Promise<void> {
  await page.getByTestId(`map-marker-${code}`).dispatchEvent('click');
}

/** Codes of every marker on the map. */
export async function markerCodes(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid^="map-marker-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute('data-testid') ?? '').slice(11)),
    );
}

/** Header texts of a table without the screen-reader tooltip text. */
export async function headerTexts(table: Locator): Promise<string[]> {
  return table.locator('thead th').evaluateAll((nodes) =>
    nodes.map((node) => {
      const clone = node.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.bp-sr').forEach((sr) => sr.remove());
      return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
    }),
  );
}

/** Open "Stations in view" when it is closed. */
export async function openStations(page: Page): Promise<void> {
  const toggle = page.getByTestId('map-stations-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}
