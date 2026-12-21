/**
 * UI redesign phase 2 — every Convert, Results and History state at the five
 * reference widths in light, plus dark and high contrast at 1440px; and the
 * signed-in History (account API answered by the test, never a real database).
 *
 * Set PHASE2_SHOTS_DIR to save one full-page screenshot per state, width and
 * theme. Without it the spec still drives every state and checks it renders
 * without sideways scrolling.
 *
 * [Corpus: fr FR-085 to FR-089] [Corpus: tech-spec TR-U04] [Corpus: tests TC-UIR-305]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page, type Route } from '@playwright/test';

import { seedLocalWorkSession } from './playwright-e2e-helpers';

/** Title after validation when XSD and Schematron both ran (TC-VAL-STRICT-010). */
const CHECKED_TITLE =
  /Passed — IWXXM ready to send|Partly checked — \d+ Schematron rules? not evaluated/;

const SHOTS_DIR = process.env.PHASE2_SHOTS_DIR ?? '';
const WIDTHS = [390, 820, 1280, 1440, 1920] as const;
const HEIGHTS: Record<number, number> = {
  390: 844,
  820: 1180,
  1280: 961,
  1440: 1000,
  1920: 1080,
};
const BAD_METAR = 'METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013=';

/** Theme runs: light at every width, dark and high contrast at 1440px. */
const RUNS: Array<{ theme: string; width: number }> = [
  ...WIDTHS.map((width) => ({ theme: 'light', width })),
  { theme: 'dark', width: 1440 },
  { theme: 'hc', width: 1440 },
];

/** Store the theme and dismiss first-visit notices before the app loads. */
async function seedTheme(page: Page, theme: string): Promise<void> {
  await page.addInitScript((value) => {
    if (localStorage.getItem('theme') === null) {
      localStorage.setItem('theme', value);
    }
    const prefs = JSON.parse(localStorage.getItem('tac_privacy_preferences') ?? '{}');
    localStorage.setItem(
      'tac_privacy_preferences',
      JSON.stringify({
        ...prefs,
        schemaVersion: 2,
        necessary: true,
        workHistoryLocal: true,
        noticeAcknowledgedAt: '2026-01-01T00:00:00.000Z',
        noticeSchemaVersion: 2,
        termsAcknowledgedAt: '2026-01-01T00:00:00.000Z',
      }),
    );
  }, theme);
}

/** Save a full-page screenshot when PHASE2_SHOTS_DIR is set; always check width. */
async function shoot(
  page: Page,
  name: string,
  theme: string,
  width: number,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
  if (!SHOTS_DIR) {
    return;
  }
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({
    path: join(SHOTS_DIR, `${name}-${width}-${theme}.png`),
    fullPage: true,
  });
}

/** Convert one report on the Convert page. */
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

/** Seed History with the design's rows: three failed and one in progress. */
async function seedHistory(page: Page): Promise<void> {
  const base = {
    user_id: 'local',
    product: 'metar',
    pending_files: [],
    converted_results: [],
    errors: [],
    conversion_params: {},
    kv_upload_key: null,
    deleted_at: null,
  };
  const rows = [
    {
      id: 'h1',
      status: 'failed',
      manual_tac: 'METAR ZZZZ 021200Z 09010KT 9999 SCT018 28/24 Q1012=',
      when: '2026-12-11T20:38:00Z',
      issue: ['AIRPORT_ICAO', 'Station identifier not in the airport directory'],
    },
    {
      id: 'h2',
      status: 'failed',
      manual_tac: 'METAR CYQI 310253Z 1118Z=',
      when: '2026-10-31T02:53:00Z',
      issue: ['MISSING_OBS_TIME', 'METAR missing observation time ddhhmmZ'],
    },
    {
      id: 'h3',
      status: 'failed',
      manual_tac: 'SPECI 291954Z=',
      when: '2026-10-29T21:54:00Z',
      issue: [
        'FIRST_GROUPS_FORMAT',
        'Identification groups do not match a METAR or SPECI',
      ],
    },
    {
      id: 'h4',
      status: 'draft',
      manual_tac: 'TAF TTPP 291500Z',
      when: '2026-10-29T15:42:00Z',
      issue: null,
    },
  ];
  for (const row of rows) {
    await seedLocalWorkSession(page, {
      ...base,
      id: row.id,
      status: row.status,
      title: 'Report',
      manual_tac: row.manual_tac,
      issues: row.issue
        ? [{ code: row.issue[0], message: row.issue[1], level: 'error' }]
        : [],
      created_at: row.when,
      updated_at: row.when,
    });
  }
}

/** Answer the account History API from memory (signed-in History). */
async function fakeAccount(page: Page): Promise<void> {
  const session = {
    id: 'srv-1',
    user_id: 'u1',
    product: 'metar',
    status: 'failed',
    title: 'METAR TTPP',
    manual_tac: BAD_METAR,
    pending_files: [],
    converted_results: [],
    errors: [],
    issues: [
      {
        code: 'MISSING_OBS_TIME',
        message: 'METAR missing observation time ddhhmmZ',
        level: 'error',
      },
    ],
    conversion_params: {},
    kv_upload_key: null,
    deleted_at: null as string | null,
    created_at: '2026-12-18T18:02:00Z',
    updated_at: '2026-12-18T18:02:00Z',
  };
  let rows = [
    session,
    {
      ...session,
      id: 'srv-2',
      status: 'draft',
      manual_tac: 'TAF TTPP 181500Z',
      issues: [],
    },
  ];
  await page.addInitScript(() => {
    localStorage.setItem('access_token', 'fake.jwt.token');
    localStorage.setItem('expires_at', String(Math.floor(Date.now() / 1000) + 3600));
  });
  await page.route('**/api/v1/work-sessions**', async (route: Route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (url.pathname.endsWith('/trash') && method === 'DELETE') {
      const before = rows.length;
      rows = rows.filter((r) => !r.deleted_at);
      return json({ purged: before - rows.length });
    }
    if (url.pathname.endsWith('/export')) {
      return json({
        schema: 'tac-work-sessions-export-v1',
        exported_at: new Date().toISOString(),
        sessions: rows,
      });
    }
    if (url.pathname.endsWith('/restore')) {
      const id = url.pathname.split('/').at(-2);
      rows = rows.map((r) => (r.id === id ? { ...r, deleted_at: null } : r));
      return json(rows.find((r) => r.id === id));
    }
    if (method === 'DELETE') {
      const id = url.pathname.split('/').at(-1);
      rows = rows.map((r) =>
        r.id === id ? { ...r, deleted_at: new Date().toISOString() } : r,
      );
      return json(rows.find((r) => r.id === id));
    }
    return json({ items: rows, total: rows.length, page: 1, limit: 100 });
  });
}

for (const { theme, width } of RUNS) {
  test.describe(`phase 2 states ${width}px ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await seedTheme(page, theme);
      await page.setViewportSize({ width, height: HEIGHTS[width] ?? 1000 });
    });

    test('Convert: draft, drawers, working, offline, failed, converted, valid', async ({
      page,
    }) => {
      await page.goto('/');
      await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });
      await shoot(page, 'convert-draft', theme, width);
      await page.getByTestId('convert-settings-cog').click();
      await expect(
        page.getByRole('dialog', { name: 'Report options', exact: true }),
      ).toBeVisible();
      await shoot(page, 'convert-drawer-options', theme, width);
      await page.keyboard.press('Escape');
      await page.getByTestId('convert-open-recent').click();
      await shoot(page, 'convert-drawer-recent', theme, width);
      await page.keyboard.press('Escape');

      await page.route('**/api/v1/convert', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        await route.continue().catch(() => undefined);
      });
      await page.getByTestId('convert-examples').selectOption('sigmet');
      await page.getByTestId('convert-button').click();
      await expect(page.getByTestId('convert-working')).toContainText('Step 3 of 3', {
        timeout: 20_000,
      });
      await shoot(page, 'convert-working', theme, width);
      await page.getByTestId('convert-cancel').click();
      await page.unroute('**/api/v1/convert');

      await page.route('**/api/v1/decode-tac', (route) =>
        route.abort('connectionrefused'),
      );
      await page.getByTestId('convert-button').click();
      await expect(page.getByTestId('convert-offline')).toBeVisible({
        timeout: 20_000,
      });
      await shoot(page, 'convert-offline', theme, width);
      await page.unroute('**/api/v1/decode-tac');

      await convert(page, { text: BAD_METAR });
      await expect(page.getByTestId('convert-failed')).toBeVisible();
      await shoot(page, 'convert-failed', theme, width);

      await convert(page, { example: 'sigmet' });
      await expect(page.getByTestId('convert-result')).toHaveAttribute(
        'data-stage',
        'converted',
      );
      await shoot(page, 'convert-converted', theme, width);
      await page.getByTestId('convert-acc-decoded').click();
      await shoot(page, 'convert-converted-decoded', theme, width);
      await page.getByTestId('convert-acc-validation').click();
      await page.getByTestId('validate-iwxxm-report').click();
      await expect(page.getByTestId('convert-result')).toHaveAttribute(
        'data-stage',
        'valid',
        { timeout: 60_000 },
      );
      await shoot(page, 'convert-valid', theme, width);
    });

    test('Results: empty, converted, each panel, valid', async ({ page }) => {
      await page.goto('/results');
      await expect(page.getByTestId('results-empty')).toBeVisible({ timeout: 20_000 });
      await shoot(page, 'results-empty', theme, width);
      await page.goto('/');
      await convert(page, { example: 'sigmet' });
      await page.getByTestId('convert-review-results').click();
      await expect(page.getByTestId('results-status')).toBeVisible();
      await shoot(page, 'results-converted', theme, width);
      for (const panel of ['validation', 'notes', 'groups', 'files'] as const) {
        await page.getByTestId(`results-acc-${panel}`).click();
        if (panel === 'groups') {
          await page
            .getByTestId('results-group-row')
            .filter({ hasText: 'FL430' })
            .click();
        }
        await shoot(page, `results-open-${panel}`, theme, width);
      }
      await page.getByTestId('results-validate').click();
      // TC-VAL-STRICT-010: both checks ran; "Partly checked" while some rules are unevaluated.
      await expect(page.getByTestId('results-status')).toContainText(CHECKED_TITLE, {
        timeout: 60_000,
      });
      await shoot(page, 'results-valid', theme, width);
    });

    test('History: empty, default, open row, trash', async ({ page }) => {
      await page.goto('/history');
      await expect(page.getByTestId('history-empty')).toBeVisible({ timeout: 20_000 });
      await shoot(page, 'history-empty', theme, width);
      await seedHistory(page);
      await page.reload();
      await expect(page.getByTestId('history-attention')).toContainText(
        '3 reports need attention',
      );
      await shoot(page, 'history-default', theme, width);
      await page.getByTestId('history-group-attn-toggle').click();
      await page
        .getByTestId('history-group-attn')
        .getByTestId('history-row-toggle')
        .filter({ hasText: 'ZZZZ' })
        .click();
      await shoot(page, 'history-open-row', theme, width);
      await page.getByTestId('history-trash').click();
      await page.getByTestId('history-group-trash-toggle').click();
      await page.getByTestId('history-more').click();
      await shoot(page, 'history-trash', theme, width);
    });

    test('History: signed in', async ({ page }) => {
      await fakeAccount(page);
      await page.goto('/history');
      await expect(page.getByTestId('history-sub')).toContainText(
        'Synced to your account',
        { timeout: 20_000 },
      );
      await expect(page.getByTestId('history-attention')).toContainText(
        '1 report needs attention',
      );
      await shoot(page, 'history-signed', theme, width);
    });
  });
}

test.describe('History signed in (account API answered by the test)', () => {
  test('trashes, restores, empties and exports through the account API', async ({
    page,
  }) => {
    await seedTheme(page, 'light');
    await fakeAccount(page);
    await page.goto('/history');
    await page.getByTestId('history-group-attn-toggle').click();
    await page
      .getByTestId('history-group-attn')
      .getByTestId('history-row-toggle')
      .click();
    await page.getByTestId('history-trash').click();
    await expect(page.getByTestId('history-group-trash-toggle')).toContainText(
      '1 report.',
    );
    await page.getByTestId('history-group-trash-toggle').click();
    await page
      .getByTestId('history-group-trash')
      .getByTestId('history-row-toggle')
      .click();
    await page.getByTestId('history-restore').click();
    await expect(page.getByTestId('history-attention')).toBeVisible();
    await page.getByTestId('history-group-attn-toggle').click();
    await page
      .getByTestId('history-group-attn')
      .getByTestId('history-row-toggle')
      .click();
    await page.getByTestId('history-trash').click();
    await page.getByTestId('history-group-trash-toggle').click();
    await page.getByTestId('history-empty-trash').click();
    await page.getByTestId('history-empty-trash-yes').click();
    await expect(page.getByText('Deleted 1 report for good')).toBeVisible();
    await page.getByTestId('history-more').click();
    const download = page.waitForEvent('download');
    await page.getByTestId('export-sessions').click();
    expect((await download).suggestedFilename()).toMatch(/^tac-history-\d{8}\.json$/);
  });
});
