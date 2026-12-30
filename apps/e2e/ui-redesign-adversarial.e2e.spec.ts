/**
 * UI redesign phase 2 — regressions from the adversarial frontend pass
 * (notes: phase-2-adversarial-frontend.md, ADV-FE-01 to ADV-FE-14), run
 * against the real local API. Each test names the finding it guards.
 *
 * [Corpus: fr FR-085 FR-086 FR-089] [Corpus: tests TC-UIR-304]
 */
import { expect, test } from '@playwright/test';

import { expectConvertResult, openPublicConverter } from './playwright-e2e-helpers';

const SCHEMA = 'tac-work-sessions-export-v1';

test.describe('Convert, Results and History hold up (adversarial regressions)', () => {
  test('ADV-FE-01: an incomplete history file imports without breaking any page', async ({
    page,
  }) => {
    await page.goto('/history');
    const sessions = [
      { product: 'metar' },
      {
        product: 'metar',
        manual_tac: null,
        issues: null,
        errors: null,
        updated_at: null,
      },
      { product: 'taf', manual_tac: 'TAF TGPY 111700Z', updated_at: 'garbage' },
    ];
    await page.getByTestId('history-import-input').setInputFiles({
      name: 'odd.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ schema: SCHEMA, sessions })),
    });
    await expect(page.getByText('Imported 3 reports')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('history-page')).toBeVisible();
    await expect(page.getByTestId('history-group-prog-toggle')).toContainText(
      '3 saved',
    );
    await openPublicConverter(page);
    await expect(page.getByTestId('convert-open-recent')).toBeVisible();
  });

  test('ADV-FE-02: a damaged tab store opens Convert and Results empty', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem(
        'tac-to-iwxxm.work-reports.v1',
        JSON.stringify({
          reports: [null, { id: 'x', outcome: 'failed', tac: 'METAR' }],
          activeId: 'x',
          options: { product: 12, multiple: 'yes', outputName: null },
        }),
      );
    });
    await openPublicConverter(page);
    await expect(page.getByTestId('convert-result-empty')).toBeVisible();
    await page.goto('/results');
    await expect(page.getByTestId('results-empty')).toBeVisible();
  });

  test('ADV-FE-03 and ADV-FE-04: leaving mid-run or New TAC stops the run', async ({
    page,
  }) => {
    let converts = 0;
    await page.route('**/api/v1/convert', async (route) => {
      converts += 1;
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      await route.continue();
    });
    await openPublicConverter(page);
    await page.getByTestId('convert-examples').selectOption('METAR');
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-stop')).toBeVisible();
    await expect.poll(() => converts).toBe(1);
    await page.getByTestId('shell-nav-history').click();
    await page.getByTestId('shell-nav-converter').click();
    // The stopped run writes nothing once its answer arrives.
    await page.waitForTimeout(4_000);
    await expect(page.getByTestId('convert-open-recent')).toHaveText('Recent (0)');
    await expect(page.getByTestId('convert-result-empty')).toBeVisible();

    await page.getByTestId('convert-button').click();
    await expect.poll(() => converts).toBe(2);
    await page.getByTestId('convert-new-tac').click();
    await page.waitForTimeout(4_000);
    await expect(page.getByTestId('tac-editor')).toHaveValue('');
    await expect(page.getByTestId('convert-open-recent')).toHaveText('Recent (0)');
  });

  test('ADV-FE-05: Fix goes to the right group after an emoji', async ({ page }) => {
    await openPublicConverter(page);
    await page
      .getByTestId('tac-editor')
      .fill('METAR TTPP 111800Z 09012KT 😀😀 9999 FEW022 31/24 QXXXX=');
    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    await page.getByRole('button', { name: 'Fix TTPP', exact: true }).click();
    // The place is a whole group of the report, never half an emoji: a field
    // holds the group, or Text selects it.
    const place = await page.evaluate(() => {
      const field = document.activeElement as HTMLInputElement;
      return field.dataset.testid === 'tac-editor'
        ? field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
        : field.value;
    });
    expect(
      'METAR TTPP 111800Z 09012KT 😀😀 9999 FEW022 31/24 QXXXX='.split(/[ =]/),
    ).toContain(place);
  });

  test('ADV-FE-07: a rate-limited convert leaves a lasting plain message', async ({
    page,
  }) => {
    await page.route('**/api/v1/convert', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: '{"code":"rate_limited","message":"x","hint":null}',
      }),
    );
    await openPublicConverter(page);
    await page.getByTestId('convert-examples').selectOption('METAR');
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-service-error')).toHaveText(
      'Too many requests. Wait a minute, then convert again.',
    );
    await page.waitForTimeout(5_000);
    await expect(page.getByTestId('convert-service-error')).toBeVisible();
  });

  test('ADV-FE-08: focus stays on Convert while it works and goes back to the drawer opener', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('convert-examples').selectOption('METAR');
    await page.getByTestId('convert-button').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('convert-result')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('convert-button')).toBeFocused();
    await page.getByTestId('convert-open-recent').focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Recent work', exact: true });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId('convert-recent-close')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(page.getByTestId('convert-open-recent')).toBeFocused();
  });

  test('ADV-FE-09: a very long token does not make the page scroll sideways', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('tac-editor').fill('A'.repeat(20_000));
    await page.getByTestId('convert-button').click();
    await expectConvertResult(page);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide).toBeLessThanOrEqual(0);
  });
});
