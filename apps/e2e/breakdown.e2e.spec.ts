/**
 * Breakdown page against the real local API: convert, open the page from
 * Results, read the parts of a group, change the report, reload, the table,
 * the CSV, print, and the narrow page.
 *
 * [Corpus: fr FR-108] [Corpus: ui-style §Breakdown] [Corpus: journeys UJ-103]
 * [Corpus: tests TC-UFB-038]
 */
import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter } from './playwright-e2e-helpers';

const METAR = 'METAR TTPP 241200Z 10012KT 9999 -SHRA FEW018 SCT040 29/24 Q1013 NOSIG=';

/** Convert a report from the Convert page. */
async function convert(page: Page, text: string): Promise<void> {
  await page.getByTestId('tac-editor').fill(text);
  await page.getByTestId('convert-button').click();
  await expect(page.getByTestId('convert-result')).toBeVisible({ timeout: 45_000 });
}

/** Convert a METAR and open its breakdown from Results. */
async function openBreakdown(page: Page): Promise<void> {
  await openPublicConverter(page);
  await convert(page, METAR);
  await page.getByTestId('convert-review-results').click();
  await page.getByTestId('results-breakdown').click();
  await expect(page).toHaveURL(/\/breakdown$/);
}

/** Cell of one TAC group. */
const cell = (page: Page, value: string) =>
  page
    .getByTestId('breakdown-cell')
    .filter({ has: page.getByText(value, { exact: true }) });

test.describe('Breakdown', () => {
  test('AC29 AC30 shows each part with its piece of the file, and keeps the report on reload', async ({
    page,
  }) => {
    await openPublicConverter(page);
    // Opposite state: Convert has the side menu.
    await expect(page.getByTestId('shell-side-nav')).toBeVisible();
    await openBreakdown(page);
    await expect(page.getByTestId('shell-side-nav')).toHaveCount(0);
    await expect(page.getByTestId('breakdown-cell')).toHaveCount(12);
    await cell(page, '29/24').click();
    const parts = page.getByTestId('breakdown-part');
    await expect(parts).toHaveCount(2);
    await expect(parts.nth(0)).toContainText('airTemperature');
    await expect(parts.nth(0)).not.toContainText('dewpointTemperature');
    await expect(parts.nth(1)).toContainText('dewpointTemperature');
    await expect(page.getByTestId('breakdown-count')).toHaveText('9 of 12');

    await page.reload();
    await expect(page.getByTestId('breakdown-report-select')).toContainText(
      'METAR TTPP',
    );
    await expect(cell(page, '29/24')).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
  });

  test('AC29 says there is no report in a new tab', async ({ page }) => {
    await page.goto('/breakdown');
    await expect(page.getByTestId('breakdown-empty')).toContainText('No report');
    await page.getByRole('link', { name: 'Convert a report', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('AC31 AC32 lists the rest of the file, prints without menu and buttons, and saves a CSV', async ({
    page,
  }) => {
    await openBreakdown(page);
    await page.getByRole('button', { name: 'File header', exact: true }).click();
    await expect(page.getByTestId('breakdown-panel')).toContainText('<?xml version');
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await expect(page.getByTestId('breakdown-row')).toHaveCount(15);

    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
    const file = await saved;
    expect(file.suggestedFilename()).toMatch(/-breakdown\.csv$/);
    const csv = await readFile(await file.path(), 'utf8');
    expect(csv).toContain('"TAC","Decoded","IWXXM"');
    expect(csv).toContain(`"'-SHRA"`);

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('breakdown-table')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Breakdown', exact: true }),
    ).toBeHidden();
    await expect(page.getByRole('contentinfo')).toBeHidden();
  });

  test('opens the panel under the line of the chosen group on a narrow page', async ({
    page,
  }) => {
    await openBreakdown(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await cell(page, 'TTPP').click();
    const panel = await page.getByTestId('breakdown-panel').boundingBox();
    const chosen = await cell(page, 'TTPP').boundingBox();
    const next = await cell(page, '241200Z').boundingBox();
    expect(panel!.y).toBeGreaterThanOrEqual(chosen!.y + chosen!.height - 2);
    expect(next!.y).toBeGreaterThanOrEqual(panel!.y + panel!.height - 2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
