/**
 * Shared helpers for the Beta Station health specs
 * (`beta-station-health*.e2e.spec.ts`).
 *
 * Exact values come from the seeded demo stations
 * (`apps/backend/scripts/seed_beta_pages_demo.py`): TTPP has TAF timeliness
 * 0 %.
 *
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: product §F39] [Corpus: tests]
 */
import fs from 'node:fs';

import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';

import { betaApi, seedBetaDisplay } from './playwright-beta-auth';

/** Seeded station with TAF timeliness 0 %. */
export const BAD = 'TTPP';

/** Overview fields the spec reads. */
export interface Overview {
  window: string;
  stations: {
    icao: string;
    name: string;
    country: string;
    icao_region: string;
    wmo_region: string;
    cmo_member: boolean;
    wmo_met: boolean;
    reporting_met: boolean;
    quality_met: boolean;
    errors: number;
    has_schedule: boolean;
    metrics: Record<string, number | null>;
  }[];
  summary: {
    station_count: number;
    met_count: number;
    reporting_met_count: number;
    quality_met_count: number;
    error_total: number;
    error_station_count: number;
  };
  needs_action: {
    below_target: { icao: string; metric_id: string; pct: number }[];
  };
}

/** Header texts each Columns view shows, from the design. */
export const VIEW_HEADERS: Record<string, string[]> = {
  comp: ['Station', 'WMO standards', 'Lowest metric', 'Converter errors'],
  rep: [
    'Station',
    'METAR availability (%)',
    'METAR timeliness (%)',
    'TAF availability (%)',
    'TAF timeliness (%)',
  ],
  qual: [
    'Station',
    'TAC syntax valid (%)',
    'IWXXM XSD pass (%)',
    'IWXXM Schematron pass (%)',
  ],
  conv: [
    'Station',
    'Reports received',
    'Converted (%)',
    'Converter errors',
    'Warnings',
    'Most common issue',
  ],
  all: [
    'Station',
    'METAR availability (%)',
    'METAR timeliness (%)',
    'TAF availability (%)',
    'TAF timeliness (%)',
    'TAC syntax valid (%)',
    'IWXXM XSD pass (%)',
    'IWXXM Schematron pass (%)',
    'Converter errors',
    'Warnings',
  ],
};

/** GET the overview the page shows by default (last 30 days). */
export async function fetchOverview(
  request: APIRequestContext,
  query = 'window=30d',
): Promise<Overview> {
  const response = await betaApi(request, 'GET', `/station-health/overview?${query}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as Overview;
}

/** Lowest TAF timeliness in the Needs action list; any station can hold it on staging. */
export async function lowTafTimeliness(
  request: APIRequestContext,
): Promise<{ icao: string; pct: number }> {
  const { needs_action } = await fetchOverview(request);
  const low = needs_action.below_target.find((b) => b.metric_id === 'taf_timeliness');
  expect(low, 'no station is below the TAF timeliness target').toBeDefined();
  return low as { icao: string; pct: number };
}

/** Open the page with Beta features on and wait for the table. */
export async function openHealth(page: Page, path = '/station-health'): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('health-page')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible({ timeout: 30_000 });
}

/** Station codes of the table rows, in order. */
export async function rowCodes(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid^="health-row-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute('data-testid') ?? '').slice(11)),
    );
}

/** Header texts without the screen-reader tip text or sort arrows. */
export async function headerTexts(table: Locator): Promise<string[]> {
  return table.locator('thead th').evaluateAll((nodes) =>
    nodes.map((node) => {
      const clone = node.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.bp-sr').forEach((sr) => sr.remove());
      return (clone.textContent ?? '').replace(/[▲▼]/g, '').replace(/\s+/g, ' ').trim();
    }),
  );
}

/** Header cell (`th`) of a sort button. */
export function sortHeader(page: Page, key: string): Locator {
  return page.locator('th', { has: page.getByTestId(`health-sort-${key}`) });
}

/** Parse a CSV file with quoted cells and CRLF lines. */
export function parseCsv(text: string): string[][] {
  return text
    .split('\r\n')
    .filter((line) => line.length > 0)
    .map((line) => {
      const cells: string[] = [];
      let cell = '';
      let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (quoted && ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') {
          quoted = !quoted;
        } else if (ch === ',' && !quoted) {
          cells.push(cell);
          cell = '';
        } else {
          cell += ch;
        }
      }
      cells.push(cell);
      return cells;
    });
}

/** Click a control and return the text of the file it downloads. */
export async function downloadText(page: Page, control: Locator): Promise<Buffer> {
  const download = page.waitForEvent('download');
  await control.click();
  const file = await download;
  const filePath = await file.path();
  return fs.readFileSync(filePath);
}

/**
 * Tick a station checkbox with the keyboard (Space). The shell footer can
 * cover the lower rows, so a mouse click may land on the footer.
 */
export async function tick(page: Page, code: string | undefined): Promise<void> {
  const box = page.getByTestId(`health-select-${code}`);
  await box.focus();
  await page.keyboard.press('Space');
}

/**
 * Open the Needs action section with every below-target row shown. Only three
 * rows show at first, and other local stations can tie with TTPP at 0 % and
 * sort before it.
 */
export async function openNeedsAction(page: Page): Promise<void> {
  const toggle = page.getByTestId('health-act-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const more = page.getByTestId('health-act-below-more');
  if (await more.isVisible()) {
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
  }
}
