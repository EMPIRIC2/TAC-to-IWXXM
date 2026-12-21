/**
 * UI redesign phase 3 — Preferences: every control is saved, reset and
 * applied, and only on Save.
 *
 * Proves the theme (with high contrast dark and Match system), each colour
 * vision mode, each text size with the computed root font size, larger
 * report text, underlined links, reduce motion, local time on the Privacy
 * line, the default report type in the Convert storage, the converting
 * switches in `tac-to-iwxxm.app-preferences`, Beta (menu items and the
 * Dissemination section) with channel and format, Reset then Save, the
 * unsaved marker, persistence after a reload, and Clear all local data.
 *
 * [Corpus: fr FR-099 FR-083] [Corpus: tech-spec TR-10]
 * [Corpus: ui-style §Themes and display preferences] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import {
  SLOW_MACHINE,
  expect,
  fakePrivacyApi,
  KEYS,
  openPage,
  openSection,
  savePreferences,
  seedDisplay,
  storedJson,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 90_000 });

const html = (page: Page) => page.locator('html');

async function openPreferences(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page, '/preferences', 'preferences-page');
}

test.describe('UI redesign phase 3 Preferences', () => {
  test.beforeEach(async ({ page }) => {
    await seedDisplay(page, 'light');
  });

  test('TC-UIR3-PREF-001 opens on Accessibility; changes wait for Save; the unsaved marker follows', async ({
    page,
  }) => {
    await openPreferences(page);
    await expect(page.getByTestId('prefs-section-x')).toHaveAttribute(
      'data-open',
      'true',
    );
    for (const id of ['a', 't', 'c', 'b', 'y']) {
      await expect(page.getByTestId(`prefs-section-${id}`)).toHaveAttribute(
        'data-open',
        'false',
      );
    }
    // Dissemination is there only while Beta is on.
    // Opposite state: turning Beta on shows it (end of this test).
    await expect(page.getByTestId('prefs-section-d')).toHaveCount(0);
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');

    await page.getByTestId('pref-cv-mono').click();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
    // The preview follows the draft; the page does not.
    await expect(page.getByTestId('prefs-preview')).toHaveAttribute('data-cv', 'mono');
    await expect(html(page)).toHaveAttribute('data-cv', 'std');

    // Back to the saved value: nothing is unsaved.
    await page.getByTestId('pref-cv-std').click();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');

    // Opening one section closes the other.
    await openSection(page, 'prefs-section-a');
    await expect(page.getByTestId('prefs-section-x')).toHaveAttribute(
      'data-open',
      'false',
    );

    await openSection(page, 'prefs-section-b');
    await page.getByTestId('pref-show-beta').click();
    await expect(page.getByTestId('prefs-section-d')).toBeVisible();
  });

  test('TC-UIR3-PREF-002 each theme applies on Save, including high contrast dark', async ({
    page,
  }) => {
    await openPreferences(page);
    await openSection(page, 'prefs-section-a');
    for (const theme of ['dark', 'hc', 'hcd', 'light'] as const) {
      await page.getByTestId(`pref-theme-${theme}`).check();
      await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
      await savePreferences(page);
      await expect(html(page)).toHaveAttribute('data-theme', theme);
    }
    await expect(page.getByTestId('prefs-section-a')).toContainText('Theme: light.');
  });

  test('TC-UIR3-PREF-003 Match system follows the operating system', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openPreferences(page);
    await openSection(page, 'prefs-section-a');
    await page.getByTestId('pref-theme-system').check();
    await savePreferences(page);
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
  });

  test('TC-UIR3-PREF-004 each colour vision mode applies on Save', async ({ page }) => {
    await openPreferences(page);
    for (const cv of ['rg', 'by', 'mono', 'std'] as const) {
      await page.getByTestId(`pref-cv-${cv}`).click();
      await expect(page.getByTestId(`pref-cv-${cv}`)).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await savePreferences(page);
      await expect(html(page)).toHaveAttribute('data-cv', cv);
    }
  });

  test('TC-UIR3-PREF-005 each text size sets the root font size', async ({ page }) => {
    await openPreferences(page);
    const sizes = [
      ['small', '12.25px'],
      ['large', '16px'],
      ['extra-large', '18px'],
      ['standard', '14px'],
    ] as const;
    let previous = 'standard';
    for (const [size, px] of sizes) {
      await page.getByTestId(`pref-text-size-${size}`).click();
      // Not applied before Save.
      await expect(html(page)).toHaveAttribute('data-text-size', previous);
      await savePreferences(page);
      previous = size;
      await expect(html(page)).toHaveAttribute('data-text-size', size);
      expect(await html(page).evaluate((node) => getComputedStyle(node).fontSize)).toBe(
        px,
      );
    }
  });

  test('TC-UIR3-PREF-006 larger report text, underline links and reduce motion apply on Save', async ({
    page,
  }) => {
    await openPreferences(page);
    const link = page
      .getByTestId('prefs-preview')
      .getByRole('link', { name: 'links to its rule', exact: true });
    const decoration = () =>
      link.evaluate((node) => getComputedStyle(node).textDecorationLine);
    // Defaults: standard report text, links underlined, motion on.
    await expect(html(page)).toHaveAttribute('data-report-text', 'standard');
    await expect(html(page)).toHaveAttribute('data-underline-links', 'true');
    await expect(html(page)).toHaveAttribute('data-reduce-motion', 'false');
    await expect(page.getByTestId('pref-underline-links')).toBeChecked();
    expect(await decoration()).toContain('underline');

    await page.getByTestId('pref-larger-report-text').check();
    await page.getByTestId('pref-underline-links').uncheck();
    await page.getByTestId('pref-reduce-motion').check();
    // Opposite state: nothing applies before Save.
    await expect(html(page)).toHaveAttribute('data-underline-links', 'true');
    await expect(html(page)).toHaveAttribute('data-report-text', 'standard');
    await savePreferences(page);
    await expect(html(page)).toHaveAttribute('data-report-text', 'large');
    await expect(html(page)).toHaveAttribute('data-underline-links', 'false');
    await expect(html(page)).toHaveAttribute('data-reduce-motion', 'true');
    expect(await decoration()).not.toContain('underline');
    // Report text is larger than body text once on.
    const tacSize = await page
      .getByTestId('prefs-preview-tac')
      .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(tacSize).toBeGreaterThan(14);

    await page.getByTestId('pref-underline-links').check();
    await savePreferences(page);
    await expect(html(page)).toHaveAttribute('data-underline-links', 'true');
    expect(await decoration()).toContain('underline');
    expect(await storedJson(page, KEYS.display)).toMatchObject({
      largerReportText: true,
      underlineLinks: true,
      reduceMotion: true,
    });
  });

  test.describe('local time', () => {
    test.use({ timezoneId: 'America/New_York' });

    test('TC-UIR3-PREF-007 local time shows on the Privacy line only when on', async ({
      page,
    }) => {
      await openPreferences(page);
      await openSection(page, 'prefs-section-t');
      const box = page.getByTestId('pref-local-time');
      // Default is on.
      await expect(box).toBeChecked();
      await openPage(page, '/privacy', 'privacy-page');
      await expect(page.getByTestId('privacy-record-when')).toContainText(
        /UTC \(\d\d:\d\d local\)/,
      );

      await openPreferences(page);
      await openSection(page, 'prefs-section-t');
      await box.uncheck();
      await savePreferences(page);
      expect(await storedJson(page, KEYS.app)).toMatchObject({ showLocalTime: false });
      await openPage(page, '/privacy', 'privacy-page');
      await expect(page.getByTestId('privacy-record-when')).toContainText(
        /^Set .* UTC ·/,
      );
      await expect(page.getByTestId('privacy-record-when')).not.toContainText('local');
    });
  });

  test('TC-UIR3-PREF-008 converting defaults are stored for Convert', async ({
    page,
  }) => {
    await openPreferences(page);
    await openSection(page, 'prefs-section-c');
    await page.getByTestId('pref-report-type').selectOption('TAF');
    await page.getByTestId('pref-keep-remarks').uncheck();
    await page.getByTestId('pref-convert-on-paste').check();
    await page.getByTestId('pref-results-collapsed').uncheck();
    // Live IWXXM needs the live checks: turning the checks off clears both.
    await expect(page.getByTestId('live-validation-toggle')).toBeChecked();
    await expect(page.getByTestId('live-iwxxm-toggle')).toBeChecked();
    await page.getByTestId('live-validation-toggle').uncheck();
    await expect(page.getByTestId('live-iwxxm-toggle')).not.toBeChecked();
    // Opposite state: storage is untouched before Save.
    expect(await storedJson(page, KEYS.app)).toBeNull();
    expect(await storedJson(page, KEYS.liveWorkbench)).toBeNull();
    await savePreferences(page);
    expect(await storedJson(page, KEYS.liveWorkbench)).toMatchObject({
      liveValidation: false,
      liveIwxxm: false,
    });

    expect(await storedJson(page, KEYS.converter)).toMatchObject({ product: 'TAF' });
    expect(await storedJson(page, KEYS.app)).toMatchObject({
      defaultReportType: 'TAF',
      keepRemarks: false,
      convertOnPaste: true,
      startResultsCollapsed: false,
    });
    await expect(page.getByTestId('prefs-section-c')).toContainText(
      'TAF by default. Leave out remarks.',
    );
  });

  test('TC-UIR3-PREF-009 Beta adds the menu items and Dissemination; channel and format are stored', async ({
    page,
  }) => {
    await openPreferences(page);
    // Opposite state: the Beta menu items show after Save (checked below), and
    // the "Beta is off" note shows until then.
    await expect(page.getByTestId('shell-nav-visuals')).toHaveCount(0);
    await expect(page.getByTestId('shell-nav-beta-off')).toBeVisible();
    await openSection(page, 'prefs-section-b');
    await page.getByTestId('pref-show-beta').click();
    await expect(page.getByTestId('pref-show-beta-state')).toHaveText('On');
    // The draft shows Dissemination at once; the menu waits for Save.
    await expect(page.getByTestId('prefs-section-d')).toBeVisible();
    await expect(page.getByTestId('shell-nav-visuals')).toHaveCount(0);

    await openSection(page, 'prefs-section-d');
    await page.getByTestId('pref-channel').selectOption('edis');
    await page.getByTestId('pref-format').selectOption('both');
    await savePreferences(page);
    for (const view of ['visuals', 'feed', 'stations', 'dissemination']) {
      await expect(page.getByTestId(`shell-nav-${view}`)).toBeVisible();
    }
    // Opposite state: the note was visible at the start of this test.
    await expect(page.getByTestId('shell-nav-beta-off')).toHaveCount(0);
    expect(await storedJson(page, KEYS.app)).toMatchObject({
      channel: 'edis',
      format: 'both',
    });
    await expect(page.getByTestId('prefs-section-d')).toContainText(
      'Send TAC and IWXXM through EDIS email.',
    );
  });

  test('TC-UIR3-PREF-010 saved values survive a reload; Reset then Save puts the defaults back', async ({
    page,
  }) => {
    await openPreferences(page);
    await page.getByTestId('pref-cv-rg').click();
    await page.getByTestId('pref-text-size-large').click();
    await openSection(page, 'prefs-section-a');
    await page.getByTestId('pref-theme-hcd').check();
    await savePreferences(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    await expect(html(page)).toHaveAttribute('data-cv', 'rg');
    await expect(html(page)).toHaveAttribute('data-text-size', 'large');
    await expect(html(page)).toHaveAttribute('data-theme', 'hcd');
    await expect(page.getByTestId('pref-cv-rg')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await page.getByTestId('prefs-reset').click();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
    // Reset fills the draft only.
    await expect(html(page)).toHaveAttribute('data-cv', 'rg');
    await savePreferences(page);
    await expect(html(page)).toHaveAttribute('data-cv', 'std');
    await expect(html(page)).toHaveAttribute('data-text-size', 'standard');
    // Default theme is Match system; the browser here is light.
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    expect(await storedJson(page, KEYS.app)).toMatchObject({
      showLocalTime: true,
      defaultReportType: 'auto',
      keepRemarks: true,
      convertOnPaste: false,
      startResultsCollapsed: true,
      channel: 'wis2',
      format: 'tac',
    });
  });

  test('TC-UIR3-PREF-011 Clear all local data asks, then wipes this browser and reloads', async ({
    page,
  }) => {
    await fakePrivacyApi(page);
    const order: string[] = [];
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().includes('/api/v1/privacy/consent')
      ) {
        const body = request.postDataJSON() as { analytics?: boolean };
        order.push(body.analytics ? 'consent-on' : 'consent-off');
      }
    });
    // Analytics on first, so Clear has a choice to withdraw.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openPage(page, '/privacy', 'privacy-page');
    await page.getByRole('switch', { name: 'Usage analytics', exact: true }).click();
    await expect.poll(() => order.at(-1)).toBe('consent-on');
    await openPreferences(page);
    await page.getByTestId('pref-cv-mono').click();
    await savePreferences(page);
    expect(await storedJson(page, KEYS.display)).toMatchObject({
      colourVision: 'mono',
    });

    await openSection(page, 'prefs-section-y');
    await page.getByTestId('prefs-clear').click();
    const dialog = page.getByTestId('prefs-clear-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    // Opposite state: the dialog was visible before Cancel.
    await expect(dialog).toHaveCount(0);
    expect(await storedJson(page, KEYS.display)).toMatchObject({
      colourVision: 'mono',
    });

    await page.evaluate(
      ([onlyKey, markKey]) => {
        localStorage.setItem('tac-to-iwxxm.e2e-marker', '1');
        // "Keep me signed in" off, and this session made the sign-in.
        localStorage.setItem(onlyKey, '1');
        sessionStorage.setItem(markKey, '1');
        sessionStorage.setItem('tac-to-iwxxm.e2e-session-marker', '1');
      },
      [KEYS.signInSessionOnly, KEYS.signInSessionMark] as const,
    );
    await page.getByTestId('prefs-clear').click();
    // Count only what the confirm sends.
    order.length = 0;
    const reloaded = page.waitForEvent('load').then(() => order.push('reload'));
    await page.getByTestId('prefs-clear-dialog-confirm').click();
    await reloaded;
    // Consent off reached the server before the browser forgot its id.
    expect(order).toEqual(['consent-off', 'reload']);
    await expect(page.getByTestId('preferences-page')).toBeVisible({ timeout: 20_000 });
    const left = await page.evaluate(() => Object.keys(localStorage));
    for (const key of [
      'tac-to-iwxxm.e2e-marker',
      KEYS.app,
      KEYS.consent,
      KEYS.clientId,
      'tac-to-iwxxm.preferences-saved-at',
    ]) {
      expect(left, `${key} removed`).not.toContain(key);
    }
    // The session-only sign-in flags stay, so the operator stays signed in.
    expect(left).toContain(KEYS.signInSessionOnly);
    const session = await page.evaluate(() => Object.keys(sessionStorage));
    expect(session).toContain(KEYS.signInSessionMark);
    expect(session).not.toContain('tac-to-iwxxm.e2e-session-marker');
    await expect(html(page)).toHaveAttribute('data-cv', 'std');
    // The consent choice was cleared too, so the banner asks again.
    await expect(page.getByTestId('consent-banner')).toBeVisible();
  });

  test('TC-UIR3-PREF-012 the side menu Dark theme switch is followed while nothing is unsaved', async ({
    page,
  }) => {
    await openPreferences(page);
    await openSection(page, 'prefs-section-a');
    await expect(page.getByTestId('prefs-section-a')).toContainText('Theme: light.');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('prefs-section-a')).toContainText('Theme: dark.');
    await expect(page.getByTestId('pref-theme-dark')).toBeChecked();
    // The page follows the change: nothing becomes unsaved.
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');

    await page.getByTestId('prefs-save').click();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('UI redesign phase 3 with browser storage blocked', () => {
  test('TC-UIR3-PREF-013 settings pages render when localStorage and sessionStorage throw', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      for (const name of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, name, {
          configurable: true,
          get() {
            throw new DOMException('The operation is insecure.', 'SecurityError');
          },
        });
      }
    });
    await fakePrivacyApi(page);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width: 1440, height: 1000 });
    const pages = [
      ['/rule-catalogs', 'lint-validation-catalog-page', 'Rule catalogs'],
      ['/preferences', 'preferences-page', 'Preferences'],
      ['/privacy', 'privacy-page', 'Privacy and analytics'],
      ['/profile', 'profile-page', 'Profile'],
    ] as const;
    for (const [path, marker, title] of pages) {
      await openPage(page, path, marker);
      await expect(
        page.getByTestId(marker).getByRole('heading', { level: 1 }),
      ).toHaveText(title);
    }
    // Integration (phases 2 + 3): the rebuilt Convert, Results and History
    // also render with storage blocked. [Corpus: fr FR-085] [Corpus: fr FR-087]
    for (const [path, marker] of [
      ['/', 'convert-shell'],
      ['/results', 'results-empty'],
      ['/history', 'history-page'],
    ] as const) {
      await openPage(page, path, marker);
    }
    // Opposite state: storage really is blocked in this page.
    expect(
      await page.evaluate(() => {
        try {
          return typeof window.localStorage;
        } catch {
          return 'blocked';
        }
      }),
    ).toBe('blocked');
    expect(errors, 'uncaught page errors').toEqual([]);
  });
});
