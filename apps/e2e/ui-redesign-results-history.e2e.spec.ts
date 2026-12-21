/**
 * UI redesign phase 2 — Results and History end to end against the real local API.
 *
 * Results: report picker, five steps, Validate, notes with Show group, each
 * decoded group's IWXXM element, IWXXM and raw TAC files, Edit in Convert.
 * History (guest, browser storage): first visit, groups, attention banner,
 * search, Open in Convert, Move to trash, Restore, Empty trash, Export and
 * Import.
 *
 * [Corpus: fr FR-087 FR-088 FR-089] [Corpus: journeys UJ-UIR-202 UJ-UIR-203] [Corpus: tests TC-UIR-302 TC-UIR-303]
 */
import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter } from './playwright-e2e-helpers';

/** Title after validation when XSD and Schematron both ran (TC-VAL-STRICT-010). */
const CHECKED_TITLE =
  /Passed — IWXXM ready to send|Partly checked — \d+ Schematron rules? not evaluated/;

const BAD_METAR = 'METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013=';

/** Convert one example or text from the Convert page. */
async function convert(
  page: Page,
  report: { example?: string; text?: string },
): Promise<void> {
  if (report.example) {
    await page.getByTestId('convert-examples').selectOption(report.example);
  } else {
    await page.getByTestId('tac-editor').fill(report.text ?? '');
  }
  await page.getByTestId('convert-button').click();
  await expect(
    page.getByTestId('convert-result').or(page.getByTestId('convert-failed')),
  ).toBeVisible({ timeout: 45_000 });
}

test.describe('Results (UI redesign phase 2)', () => {
  test('says there is nothing to review before a convert', async ({ page }) => {
    await page.goto('/results');
    await expect(page.getByTestId('results-empty')).toContainText(
      'No report to review yet',
    );
    await page.getByRole('button', { name: 'Convert a report', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('reviews a SIGMET: steps, validate, notes, Show group, IWXXM element, files', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await convert(page, { example: 'sigmet' });
    await page.getByTestId('convert-review-results').click();
    await expect(page).toHaveURL(/\/results$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Results', exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('results-report-select')).toHaveValue(/.+/);
    await expect(page.getByTestId('results-status')).toContainText(
      'Converted. IWXXM is not validated yet',
    );
    await expect(page.getByTestId('results-acc-validation')).toContainText(
      '3 of 5 steps passed. 2 left.',
    );

    await page.getByTestId('results-acc-validation').click();
    await expect(page.getByTestId('results-steps').locator('li')).toHaveCount(5);
    await page.getByTestId('results-validate').click();
    // TC-VAL-STRICT-010: both checks ran; never "Not fully checked".
    await expect(page.getByTestId('results-status')).toContainText(CHECKED_TITLE, {
      timeout: 60_000,
    });
    // Opposite state: a server without the validator shows "skipped on this server".
    await expect(
      page.getByTestId('results-steps').locator('li').filter({
        hasText: 'skipped on this server',
      }),
    ).toHaveCount(0);

    await page.getByTestId('results-acc-notes').click();
    await expect(page.getByTestId('results-acc-notes')).toContainText('5 info notes.');
    await expect(page.getByTestId('results-note')).toHaveCount(5);
    await page
      .getByTestId('results-note')
      .filter({ hasText: 'POLYGON_LOCATION' })
      .getByTestId('results-show-group')
      .click();
    await expect(page.getByTestId('results-acc-groups')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const detail = page.getByTestId('results-group-detail');
    await expect(detail).toBeVisible();
    await expect(detail).toContainText('POLYGON_LOCATION');
    await expect(page.getByTestId('results-group-xml')).toContainText('<');

    const wind = page.getByTestId('results-group-row').filter({ hasText: 'FL430' });
    await wind.click();
    await expect(page.getByTestId('results-group-xml')).toContainText('upperLimit');

    await page.getByTestId('results-acc-files').click();
    await expect(page.getByTestId('results-file-xml')).toContainText('iwxxm:SIGMET');
    await page.getByTestId('results-view-tac').click();
    await expect(page.getByTestId('results-file-tac')).toContainText('LPPO SIGMET T01');
    const download = page.waitForEvent('download');
    await page.getByTestId('results-download-xml').click();
    expect((await download).suggestedFilename()).toMatch(/\.xml$/);
    await page.getByTestId('results-send').click();
    await expect(page).toHaveURL(/\/dissemination$/);
  });

  test('switches between reports and edits a failed one in Convert', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await convert(page, { example: 'metar' });
    await convert(page, { text: BAD_METAR });
    await page.goto('/results');
    await expect(page.getByTestId('results-status')).toContainText(
      'Not converted. Fix the report in Convert',
    );
    await expect(page.getByTestId('results-acc-files')).toContainText(
      'Raw TAC only. No IWXXM was made.',
    );
    const select = page.getByTestId('results-report-select');
    await expect(select.locator('option')).toHaveCount(2);
    const first = await select.locator('option').nth(1).getAttribute('value');
    await select.selectOption(first ?? '');
    await expect(page.getByTestId('results-status')).toContainText(
      'Converted. IWXXM is not validated yet',
    );
    await page.getByTestId('results-edit-in-convert').click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
  });
});

test.describe('History (UI redesign phase 2, guest)', () => {
  test('shows the first visit', async ({ page }) => {
    await page.goto('/history');
    const empty = page.getByTestId('history-empty');
    await expect(empty).toContainText('No reports yet');
    await expect(page.getByTestId('history-sub')).toContainText('Saved on this device');
    await empty.getByRole('button', { name: 'Convert a report', exact: true }).click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
  });

  test('groups reports, searches, trashes, restores, empties the trash, exports and imports', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await convert(page, { example: 'metar' });
    await convert(page, { text: BAD_METAR });
    await page
      .getByTestId('tac-editor')
      .fill('TAF TGPY 111700Z 1118/1218 09010KT 9999 SCT020=');
    // The draft saves on its own after a pause.
    await page.waitForTimeout(2_000);
    await page.getByTestId('shell-nav-history').click();
    await expect(page.getByTestId('history-attention')).toContainText(
      '1 report needs attention',
    );
    await expect(page.getByTestId('history-group-attn-toggle')).toContainText(
      '1 failed. Fix each one and convert again.',
    );
    await expect(page.getByTestId('history-group-prog-toggle')).toContainText(
      '1 saved, not converted yet.',
    );
    await expect(page.getByTestId('history-group-done-toggle')).toContainText(
      '1 report converted.',
    );

    await page.getByTestId('history-search').fill('TGPY');
    await expect(page.getByTestId('history-row')).toHaveCount(1);
    await expect(page.getByTestId('history-row')).toContainText('Not converted yet');
    await page.getByTestId('history-search').fill('nothing-like-this');
    await expect(page.getByTestId('history-no-matches')).toBeVisible();
    await page.getByTestId('history-search').fill('');

    await page.getByTestId('history-group-attn-toggle').click();
    await page
      .getByTestId('history-group-attn')
      .getByTestId('history-row-toggle')
      .click();
    await expect(page.getByTestId('history-row-detail')).toContainText(
      'First note to fix',
    );
    await expect(page.getByTestId('history-row-detail')).toContainText(
      'MISSING_OBS_TIME',
    );
    await page.getByTestId('history-trash').click();
    await expect(page.getByTestId('history-group-trash-toggle')).toContainText(
      '1 report. Each is deleted 30 days after it moved here.',
    );

    await page.getByTestId('history-group-trash-toggle').click();
    await page
      .getByTestId('history-group-trash')
      .getByTestId('history-row-toggle')
      .click();
    await expect(page.getByTestId('history-row-detail')).toContainText(
      'Deleted for good on',
    );
    await page.getByTestId('history-restore').click();
    await expect(page.getByTestId('history-attention')).toBeVisible();

    await page.getByTestId('history-more').click();
    const exported = page.waitForEvent('download');
    await page.getByTestId('export-sessions').click();
    const file = await exported;
    expect(file.suggestedFilename()).toMatch(/^tac-history-\d{8}\.json$/);
    const text = await readFile((await file.path()) as string, 'utf8');
    expect(JSON.parse(text).schema).toBe('tac-work-sessions-export-v1');

    await page.getByTestId('history-group-done-toggle').click();
    await page
      .getByTestId('history-group-done')
      .getByTestId('history-row-toggle')
      .click();
    await page.getByTestId('history-trash').click();
    await page.getByTestId('history-group-trash-toggle').click();
    await page.getByTestId('history-empty-trash').click();
    await expect(page.getByTestId('history-empty-trash-confirm')).toContainText(
      'cannot be undone',
    );
    await page.getByTestId('history-empty-trash-yes').click();
    await expect(page.getByText('Deleted 1 report for good')).toBeVisible();
    await expect(page.getByTestId('history-group-done-toggle')).toContainText(
      'None yet.',
    );

    await page.getByTestId('history-import-input').setInputFiles({
      name: 'history.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
    await expect(page.getByText('Imported 3 reports')).toBeVisible();
    await expect(page.getByTestId('history-attention')).toContainText(
      '2 reports need attention',
    );
    await page.getByTestId('history-import-input').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{oops'),
    });
    await expect(page.getByText(/not a history file/)).toBeVisible();

    await page.getByTestId('history-group-prog-toggle').click();
    // The import adds a copy of the TGPY draft beside the one already here.
    const drafts = page
      .getByTestId('history-group-prog')
      .getByTestId('history-row-toggle')
      .filter({ hasText: 'TGPY' });
    await expect(drafts).toHaveCount(2);
    await drafts.nth(0).click();
    await page.getByTestId('history-open').click();
    await expect(page.getByTestId('tac-editor')).toHaveValue(/TAF TGPY/);
  });
});
