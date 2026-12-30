/**
 * Convert with Form, Guided and several reports, against the real local API.
 *
 * One text for three ways of entry, one question at a time, a tab for each
 * report, Fix, Keep remarks, a run that stops and goes on, and every page of
 * the design at five widths in each theme.
 *
 * Set FORMS_SHOTS_DIR to save one full-page screenshot for each state, width
 * and theme.
 *
 * [Corpus: fr FR-085 FR-086 FR-109 FR-111] [Corpus: journeys UJ-106]
 * [Corpus: tests TC-UFB-080 TC-UFB-081 TC-UFB-082]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import {
  expectConvertResult,
  openPublicConverter,
  readIwxxmInResults,
} from './playwright-e2e-helpers';

const TTPP = 'METAR TTPP 241200Z 10012KT 9999 FEW018 29/24 Q1013=';
const BAD = 'METAR TBPB 241200Z 10012KT 9999 FEW01 29/24 Q1013=';
const TKPK = 'METAR TKPK 241200Z 10012KT 9999 FEW018 29/24 Q1013=';

/** Button with a name, on the whole page. */
function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: true });
}

/** Tabs of the reports, with the button that adds one. */
function tabs(page: Page) {
  return page.getByRole('group', { name: 'Reports', exact: true }).getByRole('button');
}

/** Row of a report in the result panel. */
function row(page: Page, station: string) {
  return page.getByTestId('convert-row').filter({ hasText: station });
}

test.describe('Convert: Form and Guided', () => {
  test.beforeEach(async ({ page }) => {
    await openPublicConverter(page);
  });

  test('Text, Form and Guided keep every character of a SIGMET', async ({ page }) => {
    await page.getByTestId('convert-examples').selectOption('SIGMET');
    const before = await page.getByTestId('tac-editor').inputValue();
    await button(page, 'Form').click();
    await expect(page.getByLabel('Watch office', { exact: true })).toHaveValue('TTPP');
    await button(page, 'Guided').click();
    await expect(page.getByTestId('guided-form')).toBeVisible();
    await button(page, 'Text').click();
    await expect(page.getByTestId('tac-editor')).toHaveValue(before);
  });

  test('Guided asks one field at a time and the report converts', async ({ page }) => {
    await button(page, 'Guided').click();
    const guided = page.getByTestId('guided-form');
    const answer = async (title: string, text: string) => {
      await expect(
        guided.getByRole('heading', { name: title, exact: true }),
      ).toBeVisible();
      await expect(guided.getByRole('textbox')).toHaveCount(1);
      await expect(guided.getByRole('textbox')).toBeFocused();
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    };
    await guided.getByRole('textbox').click();
    await answer('Station', 'TTPP');
    await answer('Day and time', '241200Z');
    await answer('Wind', '10012KT');
    await answer('Visibility', '9999');
    await button(page, 'None').click();
    await answer('Cloud', 'FEW018');
    await answer('Air / dew point', '29/24');
    await expect(
      guided.getByRole('heading', { name: 'Pressure (QNH)', exact: true }),
    ).toBeVisible();

    // Convert stays available before the end, and Review says what is missing.
    await expect(page.getByTestId('convert-button')).toBeEnabled();
    // The name targets the Review step only; its state mark comes before the word.
    await guided.getByRole('button', { name: /^○?\s*Review$/ }).click();
    await expect(
      guided.getByRole('heading', { name: 'Not finished yet', exact: true }),
    ).toBeVisible();
    await guided
      .getByRole('group', { name: 'Still needed:', exact: true })
      .getByRole('button', { name: 'Pressure (QNH)', exact: true })
      .click();
    await answer('Pressure (QNH)', 'Q1013');

    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    await expect(row(page, 'TTPP')).toHaveAttribute('data-state', 'converted');
    await button(page, 'Text').click();
    await expect(page.getByTestId('tac-editor')).toHaveValue(TTPP);
  });

  test('Keep remarks is on at first, and Report options turns it off', async ({
    page,
  }) => {
    const report = TTPP.replace('=', ' RMK WR//=');
    await page.getByTestId('tac-editor').fill(report);
    await page.getByTestId('convert-button').click();
    expect(await readIwxxmInResults(page)).toContain('WR//');

    await page.getByTestId('shell-nav-converter').click();
    await page.getByTestId('convert-new-tac').click();
    await page.getByTestId('convert-settings-cog').click();
    await page.getByTestId('keep-remarks-toggle').uncheck();
    await page.getByTestId('convert-options-done').click();
    await page.getByTestId('tac-editor').fill(report);
    await page.getByTestId('convert-button').click();
    // Opposite state: the first file has the remarks (above).
    expect(await readIwxxmInResults(page)).not.toContain('WR//');
  });
});

test.describe('Convert: several reports', () => {
  test.beforeEach(async ({ page }) => {
    await openPublicConverter(page);
    await page.getByTestId('tac-editor').fill([TTPP, BAD, TKPK].join('\n'));
  });

  test('a tab for each report, one failed report, and Fix', async ({ page }) => {
    await button(page, 'Form').click();
    await expect(tabs(page)).toHaveCount(4);
    await expect(tabs(page).nth(1)).toContainText('1 to fix', { timeout: 20_000 });
    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    await expect(page.getByTestId('convert-status-strip')).toContainText(
      '2 of 3 converted. 1 needs fixing',
    );
    await expect(row(page, 'TBPB')).toHaveAttribute('data-state', 'failed');

    await button(page, 'Fix TBPB').click();
    const cloud = page.getByLabel('Cloud', { exact: true });
    await expect(cloud).toBeFocused();
    await expect(cloud).toHaveValue('FEW01');
    await cloud.fill('FEW018');
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-status-strip')).toContainText(
      'All 3 converted',
      { timeout: 45_000 },
    );

    await page.getByTestId('validate-iwxxm-report').click();
    await expect(page.getByTestId('convert-result')).toHaveAttribute(
      'data-stage',
      'valid',
      { timeout: 90_000 },
    );
    const zip = page.waitForEvent('download');
    await page.getByTestId('download-zip-button').click();
    expect((await zip).suggestedFilename()).toMatch(/\.zip$/);
  });

  test('reports are added and removed, and a reload keeps text, tab and way', async ({
    page,
  }) => {
    await button(page, 'Form').click();
    await tabs(page).nth(2).click();
    await button(page, 'Remove TKPK').click();
    await expect(tabs(page)).toHaveCount(3);
    await button(page, 'Add report').click();
    await expect(page.getByLabel('Station', { exact: true })).toBeFocused();
    await page.keyboard.type('TAPA');
    await expect(tabs(page).nth(2)).toContainText('TAPA');
    // The draft is saved a moment after the last change.
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem('tac-to-iwxxm.work-reports.v1')),
      )
      .toContain('TAPA');
    await page.reload();
    await expect(tabs(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Station', { exact: true })).toHaveValue('TAPA');
  });

  test('a run pauses when the service is lost and goes on with the reports left', async ({
    page,
  }) => {
    const sent: string[] = [];
    let isLost = true;
    await page.route('**/api/v1/convert', async (route) => {
      const { tac } = route.request().postDataJSON() as { tac: string };
      sent.push(tac.slice(6, 10));
      if (isLost && sent.length === 2) {
        await route.abort('connectionrefused');
      } else {
        await route.continue();
      }
    });
    await page.getByTestId('tac-editor').fill([TTPP, TKPK].join('\n'));
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-offline')).toBeVisible({ timeout: 30_000 });
    await expect(row(page, 'TTPP')).toHaveAttribute('data-state', 'converted');
    isLost = false;
    await page.getByTestId('convert-try-again').click();
    await expect(page.getByTestId('convert-status-strip')).toContainText(
      'All 2 converted',
      { timeout: 45_000 },
    );
    // The finished report was not sent again.
    expect(sent.filter((station) => station === 'TTPP')).toHaveLength(1);
  });
});

const SHOTS_DIR = process.env.FORMS_SHOTS_DIR ?? '';
const WIDTHS = [390, 820, 1280, 1440, 1920] as const;
const THEMES = ['light', 'dark', 'hc', 'hcd'] as const;

/** Check that nothing makes the page wider than the window; save a picture. */
async function shoot(page: Page, name: string, theme: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(wide, `${name} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
    if (SHOTS_DIR) {
      mkdirSync(SHOTS_DIR, { recursive: true });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: join(SHOTS_DIR, `${name}-${width}-${theme}.png`),
        fullPage: true,
      });
    }
  }
}

for (const theme of THEMES) {
  test(`every state fits at five widths, ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await openPublicConverter(page);
    await page.getByTestId('tac-editor').fill([TTPP, BAD, TKPK].join('\n'));
    await button(page, 'Form').click();
    await expect(tabs(page).nth(1)).toContainText('1 to fix', { timeout: 20_000 });
    await shoot(page, 'form-metar', theme);
    await tabs(page).nth(1).click();
    await button(page, 'Guided').click();
    await shoot(page, 'guided-metar', theme);
    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    await shoot(page, 'results-rows', theme);
    await page.getByTestId('convert-new-tac').click();
    for (const type of ['TAF', 'SIGMET', 'TCA']) {
      await button(page, 'Text').click();
      await page.getByTestId('convert-examples').selectOption(type);
      await button(page, 'Form').click();
      await expect(page.getByTestId('report-form')).toBeVisible();
      await shoot(page, `form-${type.toLowerCase()}`, theme);
      await button(page, 'Guided').click();
      await shoot(page, `guided-${type.toLowerCase()}`, theme);
    }
    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    await button(page, /^See breakdown/).click();
    await expect(page.getByTestId('breakdown-page')).toBeVisible();
    await shoot(page, 'breakdown-tca', theme);
    await page.goBack();
    await page.getByTestId('convert-review-results').click();
    await expect(page.getByTestId('results-page')).toBeVisible();
    await shoot(page, 'results-page', theme);
  });
}

test('T42 a list with typed values looks like a select of the site, in each theme', async ({
  page,
}) => {
  await openPublicConverter(page);
  await page.getByTestId('convert-examples').selectOption('SIGMET');
  await button(page, 'Form').click();
  const looks = () =>
    page.evaluate(() => {
      const look = (element: Element) => {
        const style = getComputedStyle(element);
        return [style.borderColor, style.borderWidth, style.borderRadius, style.color];
      };
      const select = document.querySelector('select[aria-label="Report type"]');
      const choice = document.querySelector('[role="combobox"]:not(select)');
      return { select: select && look(select), choice: choice && look(choice) };
    });
  for (const theme of THEMES) {
    await page.evaluate((value) => localStorage.setItem('theme', value), theme);
    await page.reload();
    await expect(page.getByTestId('report-form')).toBeVisible();
    const { select, choice } = await looks();
    expect(select).not.toBeNull();
    expect(choice).toEqual(select);
  }
});
