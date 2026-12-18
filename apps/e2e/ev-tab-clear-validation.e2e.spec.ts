/**
 * EV-e2e-tab-clear-validation — shell tab / refresh clear + editable entries.
 *
 * Proves two operator contracts against the keep-mounted Convert shell
 * (`App.tsx` wraps FileConverter in `hidden={currentView !== 'converter'}`):
 *
 *   A. Entries stay adjustable after opening / switching shell tabs.
 *   B. Convert validation chrome leaves the operator screen when Convert is
 *      not the active shell view (or TAC is cleared).
 *   C. Refresh and related navigation keep a single primary context.
 *
 * Cases: TC-EV-TABCLR-001..005, 010..015, 020..023 (reports/requirements.md).
 *
 * Norms (reports/spec-deltas.md §Assertion coordination):
 *   - Assert Playwright VISIBILITY (`toBeVisible` / `not.toBeVisible`), not mere
 *     DOM presence — the hidden keep-mount leaves Convert nodes in the document.
 *   - NEVER assert the soft-preview guidance paragraph ("Preview is guidance
 *     only…"). Use status pills (`Convert progress` list) / `convert-status-strip`
 *     container / `tac-lint-summary` / `convert-console-panel` hosts.
 *
 * [Corpus: product §F7 §F10 §F12 §F31] [Corpus: journeys §UJ-013 §UJ-088 §UJ-089]
 * [Corpus: tests TC-F7-001 TC-F7-004 TC-UX-CALM TC-UX-DECLUTTER] [Corpus: ui-style]
 */
import { expect, test, type Page } from '@playwright/test';
import {
  clearConvertWorkbench,
  convertManualMetar,
  ensureConvertResultsDrawerOpen,
  fillManualTac,
  openBetaNavItem,
  openConvertConsoleTab,
  openConverterForE2e,
  openPreferencesFromShell,
} from './playwright-e2e-helpers';

/** Incomplete METAR (missing terminator) — drives a live lint error span. */
const BAD_METAR = 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990';
/** Golden METAR (terminated) — clean convert for lock/edit scenarios. */
const GOOD_METAR =
  'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990=';

/**
 * Side menu pages (SideNav) mapped to their landed page markers. Glossary is
 * not in the menu. Beta pages are in the menu after openBetaNavItem turns on
 * "Show Beta features". [Corpus: fr FR-082 FR-083 FR-084]
 */
const PEER_TABS: ReadonlyArray<{ nav: string; marker: string }> = [
  { nav: 'shell-nav-visuals', marker: 'decode-visuals-page' },
  { nav: 'shell-nav-catalog', marker: 'lint-validation-catalog-page' },
  { nav: 'shell-nav-dictionary', marker: 'code-name-dictionary-page' },
  { nav: 'shell-nav-stations', marker: 'station-health-page' },
];

/** Open a side menu page; Beta pages go through openBetaNavItem. */
async function openPeerTab(page: Page, nav: string): Promise<void> {
  if (nav === 'shell-nav-visuals') {
    await openBetaNavItem(page, 'visuals');
  } else if (nav === 'shell-nav-stations') {
    await openBetaNavItem(page, 'stations');
  } else {
    await page.getByTestId(nav).click();
  }
}

/**
 * Stub the live Convert APIs so lint / decode / convert are deterministic on
 * Stage. `lintError` seeds one error span (BAD_METAR); otherwise lint is clean.
 */
async function stubConvertApis(page: Page, lintError: boolean): Promise<void> {
  await page.route('**/api/v1/lint-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: !lintError,
        issues: lintError
          ? [
              {
                severity: 'error',
                code: 'MISSING_TERMINATOR',
                message: 'Report is missing the terminator',
                start: 0,
                end: 5,
              },
            ]
          : [],
        fixes: [],
        product: 'METAR',
      }),
    });
  });
  await page.route('**/api/v1/decode-tac', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: 'METAR',
        segments: [{ start: 0, end: 5, code: 'METAR', explanation: 'Report type' }],
        residuals: [],
        summary: 'METAR at KJFK',
      }),
    });
  });
  await page.route('**/api/v1/convert', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            name: 'manual_input.txt',
            content: '<iwxxm:METAR>mock-success</iwxxm:METAR>',
            tac_input: GOOD_METAR,
            source: 'manual_input',
            size_bytes: 39,
          },
        ],
        errors: [],
        issues: [],
        total_processed: 1,
        successful: 1,
        failed: 0,
      }),
    });
  });
}

/** Open Convert (guest) and seed TAC into the editable editor. */
async function openConvertWithTac(page: Page, metar: string): Promise<void> {
  await openConverterForE2e(page);
  await fillManualTac(page, metar);
  await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 15_000 });
}

/** The editable TAC textbox (not visible while post-convert locked). */
function editableEditor(page: Page) {
  return page.getByLabel('Enter METAR data manually', { exact: true });
}

/** Assert the Convert editor is in editable mode (not post-convert readonly). */
async function expectEditorEditable(page: Page): Promise<void> {
  await expect(page.getByTestId('convert-tac-editable')).toBeVisible();
  // Opposite state: convert-tac-readonly can match after a hard Convert lock.
  await expect(page.getByTestId('convert-tac-readonly')).toHaveCount(0);
  await expect(
    page.getByTestId('tac-editor').last().locator('.cm-content'),
  ).toHaveAttribute('contenteditable', 'true');
}

/** Assert every Convert validation surface is hidden from the operator screen. */
async function expectConvertValidationHidden(page: Page): Promise<void> {
  await expect(page.getByTestId('tac-lint-summary')).not.toBeVisible();
  await expect(page.getByTestId('convert-status-strip')).not.toBeVisible();
  await expect(page.getByTestId('convert-console-panel')).not.toBeVisible();
  await expect(page.getByTestId('failed-tac-cue')).not.toBeVisible();
  // Lint finding jumps (Results → TAC Validation host).
  await expect(
    page.getByRole('group', { name: 'TAC Validation findings', exact: true }),
  ).not.toBeVisible();
}

/** Assert the actionable Convert controls are hidden (not clickable). */
async function expectConvertControlsHidden(page: Page): Promise<void> {
  await expect(page.getByTestId('convert-button')).not.toBeVisible();
  await expect(page.getByTestId('new-tac-button')).not.toBeVisible();
  await expect(editableEditor(page)).not.toBeVisible();
}

test.describe('EV-e2e-tab-clear-validation — A: entries stay adjustable', () => {
  test('TC-EV-TABCLR-001: Convert → Live map → Convert keeps TAC editable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await expectEditorEditable(page);

    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });

    await page.getByTestId('shell-nav-converter').click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    await expectEditorEditable(page);

    // Typing still updates the document after the round-trip.
    await fillManualTac(page, `${BAD_METAR} RMK AO2`);
    await expect(
      page.getByTestId('tac-editor').last().locator('.cm-content'),
    ).toContainText('RMK AO2');
  });

  test('TC-EV-TABCLR-002: Convert → each peer tab → Convert keeps TAC editable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);

    for (const tab of PEER_TABS) {
      await openPeerTab(page, tab.nav);
      await expect(page.getByTestId(tab.marker)).toBeVisible({ timeout: 15_000 });

      await page.getByTestId('shell-nav-converter').click();
      await expect(page.getByTestId('convert-shell')).toBeVisible();
      await expectEditorEditable(page);
    }
  });

  test('TC-EV-TABCLR-003: Convert → Preferences (Profile) → Convert keeps TAC editable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);

    // Opposite state: shell-nav-preferences can match if prefs returns as a menu item.
    await expect(page.getByTestId('shell-nav-preferences')).toHaveCount(0);

    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-page')).toBeVisible({ timeout: 15_000 });
    await expectConvertValidationHidden(page);

    await page.getByTestId('shell-nav-converter').click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    await expectEditorEditable(page);
  });

  test('TC-EV-TABCLR-004: post-convert Edit survives a shell round-trip', async ({
    page,
  }) => {
    await stubConvertApis(page, false);
    await openConverterForE2e(page);
    await convertManualMetar(page, GOOD_METAR);

    // Convert locks the editor until Edit (UJ-088 / TC-UX-CALM-006).
    await expect(page.getByTestId('convert-button')).toHaveAttribute(
      'aria-busy',
      'false',
    );
    await expect(page.getByTestId('convert-tac-readonly')).toBeVisible();
    await page
      .getByTestId('convert-tac-edit')
      .evaluate((el: HTMLElement) => el.click());
    await expectEditorEditable(page);

    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await page.getByTestId('shell-nav-converter').click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    // Edit state persists across the round-trip — editor stays adjustable.
    await expectEditorEditable(page);
  });

  test('TC-EV-TABCLR-005: results-drawer tab switch does not lock the editor', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await expectEditorEditable(page);

    await ensureConvertResultsDrawerOpen(page, 15_000);
    for (const tab of [
      'convert-results-tab-iwxxm',
      'convert-results-tab-console',
      'convert-results-tab-decoder',
      'convert-results-tab-downloads',
    ]) {
      await page.getByTestId(tab).click();
      await expectEditorEditable(page);
    }
  });
});

test.describe('EV-e2e-tab-clear-validation — B: validation cleared when absent', () => {
  test('TC-EV-TABCLR-010: shell leave hides Convert validation chrome', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await openConvertConsoleTab(page);
    await expect(page.getByTestId('tac-lint-summary')).toBeVisible();
    await expect(page.getByTestId('tac-lint-summary')).toContainText(/error/i);
    await expect(page.getByTestId('tac-validation-findings')).toBeVisible();

    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('live-world-map')).toBeVisible({ timeout: 15_000 });
    await expectConvertValidationHidden(page);
  });

  test('TC-EV-TABCLR-011: shell leave makes Convert controls unactionable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await expect(page.getByTestId('convert-button')).toBeVisible();

    await page.getByTestId('shell-nav-catalog').click();
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible({
      timeout: 15_000,
    });
    await expectConvertControlsHidden(page);
  });

  test('TC-EV-TABCLR-012: clearing TAC idles the live validation', async ({ page }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await openConvertConsoleTab(page);
    await expect(page.getByTestId('tac-lint-summary')).toContainText(/error/i);
    await expect(page.getByTestId('tac-editor')).toHaveAttribute(
      'data-issue-span-count',
      '1',
    );

    await clearConvertWorkbench(page);
    await openConvertConsoleTab(page);

    await expect(page.getByTestId('tac-editor')).toHaveAttribute(
      'data-issue-span-count',
      '0',
    );
    await expect(page.getByTestId('tac-lint-summary')).toContainText('not checked yet');
    // Opposite state: failed-tac-cue can match while lint errors are active.
    await expect(page.getByTestId('failed-tac-cue')).toHaveCount(0);
  });

  test('TC-EV-TABCLR-013: clearing the workbench empties results validation', async ({
    page,
  }) => {
    await stubConvertApis(page, false);
    await openConverterForE2e(page);
    await convertManualMetar(page, GOOD_METAR);
    await ensureConvertResultsDrawerOpen(page, 15_000);
    await expect
      .poll(async () => page.locator('[data-testid^="result-item-"]').count(), {
        timeout: 15_000,
      })
      .toBeGreaterThan(0);

    await clearConvertWorkbench(page);
    await openConvertConsoleTab(page);

    // Opposite state: result-item-* matched above before Clear workbench.
    await expect(page.locator('[data-testid^="result-item-"]')).toHaveCount(0);
    await expect(page.getByTestId('tac-lint-summary')).toContainText('not checked yet');
  });

  test('TC-EV-TABCLR-014: TAC Validation is the results validation host', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);

    await openConvertConsoleTab(page);
    await expect(page.getByTestId('convert-console-panel')).toBeVisible();
    await expect(page.getByTestId('convert-status-strip')).toBeVisible();
    await expect(page.getByTestId('tac-validation-findings')).toBeVisible();
    await expect(page.getByTestId('tac-lint-summary')).toBeVisible();
    // Status PILLS list — never the soft-preview guidance paragraph.
    await expect(
      page.getByRole('list', { name: 'Convert progress', exact: true }),
    ).toBeVisible();
    // Opposite state: tac-lint-summary matched above under Results → TAC Validation.
    await expect(
      page.getByTestId('live-convert-panes').getByTestId('tac-lint-summary'),
    ).toHaveCount(0);
    // Opposite state: convert-results-tab-map can match if Map returns to Results.
    await expect(page.getByTestId('convert-results-tab-map')).toHaveCount(0);
  });

  test('TC-EV-TABCLR-015: non-Convert pages hide Convert status chrome', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    // Prime the results host so the status strip exists in the DOM before leaving.
    await openConvertConsoleTab(page);
    await expect(page.getByTestId('convert-status-strip')).toBeVisible();

    for (const tab of PEER_TABS.slice(0, 3)) {
      await openPeerTab(page, tab.nav);
      await expect(page.getByTestId(tab.marker)).toBeVisible({ timeout: 15_000 });
      await expectConvertValidationHidden(page);
    }
  });
});

test.describe('EV-e2e-tab-clear-validation — C: refresh / related navigation', () => {
  test('TC-EV-TABCLR-020: soft reload on Convert mounts a clean Convert context', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);

    await page.reload({ waitUntil: 'domcontentloaded' });

    // targets: brand H1 on the Convert shell after reload
    await expect(page.getByRole('heading', { name: /^TAC to IWXXM$/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 15_000 });
    // Opposite state: decode-visuals-page can match when Live map is the primary view.
    await expect(page.getByTestId('decode-visuals-page')).toHaveCount(0);
  });

  test('TC-EV-TABCLR-021: reload on Live map keeps Live map as the single context', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await openBetaNavItem(page, 'visuals');
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 15_000,
    });

    await page.reload({ waitUntil: 'domcontentloaded' });

    // Each page has its own URL (D-033): reload stays on /live-map.
    await expect(page).toHaveURL(/\/live-map$/);
    await expect(page.getByTestId('decode-visuals-page')).toBeVisible({
      timeout: 20_000,
    });
    // Single context: Convert stays mounted but is not on screen.
    await expect(page.getByTestId('convert-shell')).not.toBeVisible();

    await page.getByTestId('shell-nav-converter').click();
    await expect(page).toHaveURL(/\/$/);
    // Opposite state: decode-visuals-page was visible before this click.
    await expect(page.getByTestId('decode-visuals-page')).toHaveCount(0);
  });

  test('TC-EV-TABCLR-022: New TAC clears validation and keeps the editor editable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);
    await openConvertConsoleTab(page);
    await expect(page.getByTestId('tac-lint-summary')).toContainText(/error/i);

    await page.getByTestId('new-tac-button').click();
    await openConvertConsoleTab(page);

    await expect(page.getByTestId('tac-editor')).toHaveAttribute(
      'data-issue-span-count',
      '0',
    );
    await expect(page.getByTestId('tac-lint-summary')).toContainText('not checked yet');
    // Opposite state: failed-tac-cue can match while lint errors are active.
    await expect(page.getByTestId('failed-tac-cue')).toHaveCount(0);
    await expectEditorEditable(page);
  });

  test('TC-EV-TABCLR-023: History open → Convert keeps the loaded TAC editable', async ({
    page,
  }) => {
    await stubConvertApis(page, true);
    await openConvertWithTac(page, BAD_METAR);

    await page.getByTestId('shell-nav-history').click();
    await expect(
      page.getByRole('heading', { name: 'My METARs', exact: true }),
    ).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('shell-nav-converter').click();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    // Loaded/kept session stays editable; validation matches the editor TAC.
    await expectEditorEditable(page);
    await expect(
      page.getByTestId('tac-editor').last().locator('.cm-content'),
    ).toContainText('METAR KJFK');
  });
});
