/**
 * UI redesign phase 3 — full-page screenshots of every phase 3 page and
 * state, for design review. Skipped unless UI_REDESIGN_SHOTS_DIR is set.
 *
 * Widths 390, 820, 1280, 1440 and 1920 in light, plus dark and high
 * contrast (theme `hc`) at 1440. File names: <page>-<state>-<width>-<theme>.png.
 * Privacy API calls are answered by a fake and Supabase by routes, so no
 * shot depends on the shared API's rate limit or on a real account.
 *
 * [Corpus: fr FR-098 FR-099 FR-100 FR-101 FR-103 FR-104]
 * [Corpus: ui-style §Page frame] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import { openConversionSteps } from './playwright-e2e-helpers';
import {
  REFERENCE_WIDTHS,
  SLOW_MACHINE,
  baseUrl,
  expect,
  fakePrivacyApi,
  fakeSupabaseAnonymous,
  openPage,
  openSection,
  seedDisplay,
  shoot,
  signInWithRoutedSupabase,
  storageWithoutConsent,
} from './ui-redesign-phase3-helpers';

const SHOTS_DIR = process.env.UI_REDESIGN_SHOTS_DIR ?? '';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 300_000 });

const COMBOS: { width: number; theme: string }[] = [
  ...REFERENCE_WIDTHS.map((width) => ({ width, theme: 'light' })),
  { width: 1440, theme: 'dark' },
  { width: 1440, theme: 'hc' },
];

/** Shot helper bound to one width and theme. */
function shooter(page: Page, width: number, theme: string) {
  return async (name: string, state: string) => {
    // Let the open/close reveal finish.
    await page.waitForTimeout(250);
    await shoot(page, SHOTS_DIR, `${name}-${state}-${width}-${theme}.png`);
  };
}

async function prepare(page: Page, width: number, theme: string): Promise<void> {
  await seedDisplay(page, theme);
  await fakePrivacyApi(page);
  await page.setViewportSize({ width, height: 900 });
}

test.describe('UI redesign phase 3 screenshots', () => {
  test.skip(SHOTS_DIR === '', 'Set UI_REDESIGN_SHOTS_DIR to save the screenshots');

  for (const { width, theme } of COMBOS) {
    test(`TC-UIR3-SHOTS pages ${width}px ${theme}`, async ({ page }) => {
      await prepare(page, width, theme);
      await fakeSupabaseAnonymous(page);
      const snap = shooter(page, width, theme);

      // Rule catalogs
      await openPage(page, '/rule-catalogs', 'lint-validation-catalog-page');
      await expect(page.getByText('Loading rules…')).toHaveCount(0, {
        timeout: 30_000,
      });
      await snap('rules', 'closed');
      await openSection(page, 'rules-group-error');
      await snap('rules', 'group-open');
      const row = page.getByTestId('lint-validation-catalog-entry-AUTO_MISPLACED');
      await row.locator('button.pg-rrow').click();
      await expect(row.getByTestId('rule-example-fail')).toBeVisible();
      await snap('rules', 'row-open');

      // Code names
      await openPage(page, '/code-names', 'code-name-dictionary-page');
      await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
        /code names$/,
        {
          timeout: 30_000,
        },
      );
      await snap('codes', 'closed');
      await openSection(page, 'codes-group-af');
      await snap('codes', 'group-open');
      await page
        .getByRole('group', { name: 'Product', exact: true })
        .getByRole('button', { name: 'TAF', exact: true })
        .click();
      await expect(page.getByTestId('code-name-dictionary-count')).toContainText(
        'used in TAF',
      );
      await snap('codes', 'chip-selected');

      // Help
      await openPage(page, '/help', 'help-page');
      await snap('help', 'closed');
      await openSection(page, 'help-section-quick-path');
      await snap('help', 'one-open');

      // Preferences
      await openPage(page, '/preferences', 'preferences-page');
      await snap('preferences', 'default');
      await page.evaluate(() => sessionStorage.setItem('tac-to-iwxxm.prefs-open', 'b'));
      await openPage(page, '/preferences', 'preferences-page');
      await expect(page.getByTestId('prefs-section-b')).toHaveAttribute(
        'data-open',
        'true',
      );
      await snap('preferences', 'beta-open');
      await page.getByTestId('pref-show-beta').click();
      await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
      await snap('preferences', 'dirty');
      await openSection(page, 'prefs-section-d');
      await snap('preferences', 'dissemination');

      // Profile (signed out)
      await openPage(page, '/profile', 'profile-page');
      await snap('profile', 'signed-out');
      await openSection(page, 'profile-data');
      await snap('profile', 'data-open-signed-out');

      // Sign in, Create account, Reset password
      await openPage(page, '/login', 'login-view');
      await snap('signin', 'default');
      await page
        .getByRole('button', { name: 'Sign in to account', exact: true })
        .click();
      await expect(page.locator('#email-error')).toBeVisible();
      await snap('signin', 'errors');
      await openPage(page, '/register', 'register-view');
      await snap('register', 'default');
      await openPage(page, '/reset-password', 'reset-view');
      await snap('reset', 'default');

      // Privacy
      await openPage(page, '/privacy', 'privacy-page');
      await expect(page.getByTestId('privacy-verdict')).toHaveText('Analytics is off');
      await snap('privacy', 'off');
      await page.getByRole('switch', { name: 'Usage analytics', exact: true }).click();
      await expect(page.getByTestId('privacy-verdict')).toHaveText(
        'Usage analytics is on',
      );
      await snap('privacy', 'on');
      await page.getByTestId('privacy-delete').click();
      await expect(page.getByTestId('privacy-delete-dialog')).toBeVisible();
      await snap('privacy', 'delete-dialog');
      await page.getByTestId('privacy-delete-dialog-confirm').click();
      await expect(page.getByTestId('privacy-verdict')).toHaveText(
        'Your analytics data is deleted',
      );
      await snap('privacy', 'deleted');
    });

    test(`TC-UIR3-SHOTS signed-in profile ${width}px ${theme}`, async ({ page }) => {
      await prepare(page, width, theme);
      await signInWithRoutedSupabase(page);
      const snap = shooter(page, width, theme);
      await openPage(page, '/profile', 'profile-page');
      await expect(page.getByTestId('profile-account-in')).toBeVisible();
      await expect(page.getByTestId('profile-name')).toHaveText('Ana Operator');
      await snap('profile', 'signed-in');
      await openSection(page, 'profile-data');
      await snap('profile', 'data-open');
      await page.getByTestId('profile-delete-account').click();
      await expect(page.getByTestId('profile-delete-dialog')).toBeVisible();
      await snap('profile', 'delete-dialog');
    });
  }
});

test.describe('UI redesign phase 3 Conversion steps screenshots', () => {
  test.skip(SHOTS_DIR === '', 'Set UI_REDESIGN_SHOTS_DIR to save the screenshots');

  test('TC-UIR3-SHOTS preferences converting 1440px light', async ({ page }) => {
    await prepare(page, 1440, 'light');
    const snap = shooter(page, 1440, 'light');
    await openPage(page, '/preferences', 'preferences-page');
    await openSection(page, 'prefs-section-c');
    await snap('preferences', 'converting');
    await openConversionSteps(page);
    await expect(page.getByTestId('conversion-library-select')).toBeVisible();
    await snap('preferences', 'converting-steps');
  });
});

test.describe('UI redesign phase 3 consent screenshots', () => {
  test.skip(SHOTS_DIR === '', 'Set UI_REDESIGN_SHOTS_DIR to save the screenshots');
  test.use({ storageState: storageWithoutConsent(baseUrl()) });

  for (const { width, theme } of COMBOS) {
    test(`TC-UIR3-SHOTS consent ${width}px ${theme}`, async ({ page }) => {
      await prepare(page, width, theme);
      const snap = shooter(page, width, theme);
      await openPage(page, '/', 'consent-banner');
      await snap('consent', 'ask');
      await page
        .getByTestId('consent-banner')
        .getByRole('button', { name: 'Choose', exact: true })
        .click();
      await expect(page.getByTestId('consent-choose')).toBeVisible();
      await snap('consent', 'choose');
      await page.getByTestId('consent-usage').check();
      await page.getByRole('button', { name: 'Save my choice', exact: true }).click();
      await expect(page.getByTestId('consent-done')).toBeVisible();
      await snap('consent', 'done');
    });
  }
});
