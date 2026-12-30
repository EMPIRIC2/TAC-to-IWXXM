/**
 * UI redesign phase 3 — Rule catalogs: search, filters, sort, groups and
 * rows, checked examples, the "(paid)" tooltip by keyboard, a deep link from
 * a note in Results, and search text shown as text.
 *
 * [Corpus: fr FR-103] [Corpus: ui-style §Rule catalogs] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import { convertManualMetar, expectConvertResult } from './playwright-e2e-helpers';
import {
  SLOW_MACHINE,
  expect,
  openPage,
  openSection,
  sectionHead,
  seedDisplay,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 90_000 });

/** Number in a group's count tag. */
async function groupCount(page: Page, level: string): Promise<number> {
  const text = await sectionHead(page.getByTestId(`rules-group-${level}`))
    .locator('.pg-tag')
    .innerText();
  return Number(text.trim());
}

async function openRules(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page, '/rule-catalogs', 'lint-validation-catalog-page');
  await expect
    .poll(() => groupCount(page, 'error'), { timeout: 30_000 })
    .toBeGreaterThan(0);
}

/** Codes listed in an open group, in page order. */
async function codesIn(page: Page, level: string): Promise<string[]> {
  return page
    .getByTestId(`rules-group-${level}`)
    .locator('[data-testid^="lint-validation-catalog-entry-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        (node as HTMLElement).dataset.testid!.replace(
          'lint-validation-catalog-entry-',
          '',
        ),
      ),
    );
}

test.describe('UI redesign phase 3 Rule catalogs', () => {
  test.beforeEach(async ({ page }) => {
    await seedDisplay(page, 'light');
  });

  test('TC-UIR3-RULES-001 groups start closed; one group and one row open at a time', async ({
    page,
  }) => {
    await openRules(page);
    for (const level of ['error', 'warning', 'info']) {
      await expect(page.getByTestId(`rules-group-${level}`)).toHaveAttribute(
        'data-open',
        'false',
      );
    }
    await expect(page.getByTestId('rules-group-error')).toContainText(
      'Each one blocks conversion.',
    );

    await openSection(page, 'rules-group-error');
    const row = page.getByTestId('lint-validation-catalog-entry-AUTO_MISPLACED');
    const head = row.locator('button.pg-rrow');
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await head.click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    const detail = row.getByTestId('lint-validation-catalog-detail');
    await expect(detail).toBeVisible();
    await expect(detail.getByTestId('rule-example-pass')).toContainText('Passes');
    await expect(detail.getByTestId('rule-example-fail')).toContainText('Fails');
    await expect(detail.getByTestId('rule-example-pass')).not.toContainText(
      'No checked example yet.',
    );
    await expect(detail.getByTestId('rule-hits')).toBeVisible();
    await expect(detail).toContainText('If a report hits it');

    // Opening another row closes the first.
    await page
      .getByTestId('lint-validation-catalog-entry-COR_MISPLACED')
      .locator('button.pg-rrow')
      .click();
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('lint-validation-catalog-detail')).toHaveCount(1);

    // Opening another group closes the first.
    await openSection(page, 'rules-group-warning');
    await expect(page.getByTestId('rules-group-error')).toHaveAttribute(
      'data-open',
      'false',
    );
    // Closing the open group.
    await sectionHead(page.getByTestId('rules-group-warning')).click();
    await expect(page.getByTestId('rules-group-warning')).toHaveAttribute(
      'data-open',
      'false',
    );
  });

  test('TC-UIR3-RULES-002 search narrows the groups by code and by words', async ({
    page,
  }) => {
    await openRules(page);
    const before = await groupCount(page, 'error');
    await page.getByTestId('lint-validation-catalog-search').fill('AUTO_MISPLACED');
    await expect.poll(() => groupCount(page, 'error')).toBe(1);
    await expect.poll(() => groupCount(page, 'warning')).toBe(0);
    await openSection(page, 'rules-group-error');
    expect(await codesIn(page, 'error')).toEqual(['AUTO_MISPLACED']);

    // An empty group says so.
    await openSection(page, 'rules-group-info');
    await expect(page.getByTestId('rules-group-info')).toContainText(
      'No info notes match these filters.',
    );

    await page.getByTestId('lint-validation-catalog-search').fill('cloud');
    await expect.poll(() => groupCount(page, 'error')).toBeGreaterThan(0);
    expect(await groupCount(page, 'error')).toBeLessThan(before);

    await page.getByTestId('lint-validation-catalog-search').fill('');
    await expect.poll(() => groupCount(page, 'error')).toBe(before);
  });

  test('TC-UIR3-RULES-003 every filter and the sort change the list', async ({
    page,
  }) => {
    await openRules(page);
    const total = async () =>
      (await groupCount(page, 'error')) +
      (await groupCount(page, 'warning')) +
      (await groupCount(page, 'info'));
    const all = await total();
    // Opposite state: the toggle shows the filters (checked next).
    await expect(page.getByTestId('rules-filters')).toHaveCount(0);
    await page.getByTestId('rules-filters-toggle').click();
    await expect(page.getByTestId('rules-filters-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(page.getByTestId('rules-filters')).toBeVisible();

    // Product
    await page.locator('#rules-product').selectOption('TAF');
    await expect.poll(total).toBeLessThan(all);
    await page.locator('#rules-product').selectOption('All');
    await expect.poll(total).toBe(all);

    // Family
    const family = page.getByTestId('lint-validation-catalog-family-filter');
    await family.selectOption('iwxxm');
    await expect.poll(total).toBeLessThan(all);
    const iwxxm = await total();
    await family.selectOption('lint');
    await expect.poll(total).not.toBe(iwxxm);
    await family.selectOption('all');
    await expect.poll(total).toBe(all);

    // Access (the select's name is Access; its label is a tooltip term)
    const access = page.getByRole('combobox', { name: 'Access', exact: true });
    await access.selectOption('Paywall');
    await expect.poll(total).toBeLessThan(all);
    const paid = await total();
    await access.selectOption('Open');
    await expect.poll(total).toBeLessThan(all);
    expect(paid + (await total())).toBeLessThanOrEqual(all);
    await access.selectOption('All');

    // Sort: Code sorts A to Z; Level keeps catalog order.
    await openSection(page, 'rules-group-error');
    const byCode = await codesIn(page, 'error');
    expect(byCode).toEqual([...byCode].sort((a, b) => a.localeCompare(b)));
    await page.locator('#rules-sort').selectOption('Level');
    await expect.poll(() => codesIn(page, 'error')).not.toEqual(byCode);
    expect([...(await codesIn(page, 'error'))].sort()).toEqual([...byCode].sort());

    // Filters close again. Opposite state: they are still open before the click.
    await expect(page.getByTestId('rules-filters')).toBeVisible();
    await page.getByTestId('rules-filters-toggle').click();
    await expect(page.getByTestId('rules-filters')).toHaveCount(0);
  });

  test('TC-UIR3-RULES-004 "(paid)" explains itself on keyboard focus', async ({
    page,
  }) => {
    await openRules(page);
    await openSection(page, 'rules-group-error');
    await page
      .getByTestId('lint-validation-catalog-entry-AUTO_MISPLACED')
      .locator('button.pg-rrow')
      .click();
    const detail = page.getByTestId('lint-validation-catalog-detail');
    // Targets the "(paid)" term; the publisher in its tip varies by rule.
    const paid = detail.getByRole('button', {
      name: /^\(paid\) \(.+ is sold by its publisher\. The rule summary on this page is free to read\.\)$/,
    });
    await expect(paid).toBeVisible();
    // Opposite state: the bubble shows once the term has focus (checked below).
    await expect(page.locator('.pg-tipb')).toHaveCount(0);

    // Reach it with Tab from the row head.
    await page
      .getByTestId('lint-validation-catalog-entry-AUTO_MISPLACED')
      .locator('button.pg-rrow')
      .focus();
    for (let step = 0; step < 15; step += 1) {
      await page.keyboard.press('Tab');
      if (await paid.evaluate((node) => node === document.activeElement)) {
        break;
      }
    }
    await expect(paid).toBeFocused();
    const bubble = page.locator('.pg-tipb');
    await expect(bubble).toBeVisible();
    await expect(bubble).toContainText('is sold by its publisher');
    await page.keyboard.press('Escape');
    // Opposite state: the bubble was visible just before Escape.
    await expect(bubble).toHaveCount(0);
  });

  test('TC-UIR3-RULES-005 search text with markup is shown as text', async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });
    await openRules(page);
    const injection = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    const search = page.getByTestId('lint-validation-catalog-search');
    await search.fill(injection);
    await expect(search).toHaveValue(injection);
    await expect.poll(() => groupCount(page, 'error')).toBe(0);
    await openSection(page, 'rules-group-error');
    await expect(page.getByTestId('rules-group-error')).toContainText(
      'No errors match these filters.',
    );
    await page.waitForTimeout(500);
    expect(dialogs).toEqual([]);
    // Opposite state: the same markup set as HTML does match (last check here).
    await expect(page.locator('main img[src="x"]')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.querySelectorAll('main script').length),
    ).toBe(0);
    await page
      .locator('main')
      .evaluate(
        (main, markup) => main.insertAdjacentHTML('beforeend', markup),
        injection,
      );
    await expect(page.locator('main img[src="x"]')).toHaveCount(1);
  });

  test('TC-UIR3-RULES-006 a note of a failed report opens its rule in the catalog', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openPage(page, '/', 'convert-shell');
    // AUTO after the cloud group is misplaced: an error note with a code.
    await convertManualMetar(
      page,
      'METAR TTPP 021200Z 09010KT 9999 FEW020 30/24 Q1012 AUTO=',
    );
    const code = 'AUTO_MISPLACED';
    // Convert says how to fix it; Results names the rule of each note.
    await expectConvertResult(page);
    await expect(page.getByTestId('convert-row')).toHaveAttribute(
      'data-state',
      'failed',
    );
    await page.getByTestId('shell-nav-results').click();
    await page.getByTestId('results-acc-notes').click();
    const link = page.getByRole('link', { name: code, exact: true });
    await expect(link).toHaveText(code);
    await expect(link).toBeVisible({ timeout: 30_000 });
    await expect(link).toHaveAccessibleName(code);
    await link.click();
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible();
    const row = page.getByTestId(`lint-validation-catalog-entry-${code}`);
    await expect(row).toHaveAttribute('data-highlighted', 'true');
    await expect(row.getByTestId('lint-validation-catalog-detail')).toBeVisible();
  });

  test('TC-UIR3-RULES-007 the first load shows only "Loading rules…", no groups', async ({
    page,
  }) => {
    // Hold the catalog replies until the loading state is checked.
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/v1/lint-issue-catalog**', async (route) => {
      await held;
      await route.continue();
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openPage(page, '/rule-catalogs', 'lint-validation-catalog-page');
    await expect(page.getByText('Loading rules…')).toBeVisible();
    // Opposite state: the groups come once the rules arrive (checked below).
    await expect(page.locator('[data-testid^="rules-group-"]')).toHaveCount(0);
    await expect(page.getByTestId('rules-count')).toHaveText('');

    release();
    await expect(page.getByText('Loading rules…')).toHaveCount(0, { timeout: 30_000 });
    // The rules arrived, so the groups are there.
    for (const level of ['error', 'warning', 'info']) {
      await expect(page.getByTestId(`rules-group-${level}`)).toBeVisible();
    }
    await expect(page.getByTestId('rules-count')).toHaveText(/rules match\.$/);
  });
});
