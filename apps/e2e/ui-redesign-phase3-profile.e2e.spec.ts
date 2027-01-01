/**
 * UI redesign phase 3 — Profile (guest and signed in), Sign in, Create
 * account and Reset password.
 *
 * Signed-in tests use no real Auth: the app tokens and the supabase-js
 * session are seeded with a fake token, and Supabase REST calls are
 * answered by routes (no request leaves for Supabase). Delete account goes
 * to the real API, which answers 401 to the fake token; a routed 200 shows
 * the success path.
 *
 * [Corpus: fr FR-098 FR-099] [Corpus: tech-spec TR-18] [Corpus: api §Account deletion]
 * [Corpus: ui-style §Profile] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import {
  SLOW_MACHINE,
  expect,
  FAKE_USER,
  SUPABASE_SESSION_KEY,
  fakeSupabaseAnonymous,
  fillFields,
  openPage,
  openSection,
  seedDisplay,
  signInWithRoutedSupabase,
  type SupabaseLog,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ page }) => {
  await seedDisplay(page, 'light');
  await page.setViewportSize({ width: 1440, height: 1000 });
});

test.describe('UI redesign phase 3 Profile (guest)', () => {
  test('TC-UIR3-PROF-001 guest account panel, links and setup', async ({ page }) => {
    await openPage(page, '/profile', 'profile-page');
    await expect(page.getByTestId('profile-account-out')).toBeVisible();
    // Opposite state: all three signed-in sections show after sign-in (end of test).
    await expect(page.getByTestId('profile-account-in')).toHaveCount(0);
    await expect(page.getByTestId('profile-setup')).toBeVisible();
    // Signed-in sections are not offered to a guest.
    await expect(page.getByTestId('profile-details')).toHaveCount(0);
    await expect(page.getByTestId('profile-security')).toHaveCount(0);

    await page.getByTestId('profile-sign-in').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('login-view')).toBeVisible();

    await page.goBack();
    await page.getByTestId('profile-create-account').click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByTestId('register-view')).toBeVisible();

    await openPage(page, '/profile', 'profile-page');
    await page.getByTestId('workbench-open-preferences').click();
    await expect(page).toHaveURL(/\/preferences$/);
    // Plain Preferences opens at Accessibility.
    await expect(page.getByTestId('prefs-section-x')).toHaveAttribute(
      'data-open',
      'true',
    );

    await openPage(page, '/profile', 'profile-page');
    await page.getByTestId('profile-open-beta').click();
    await expect(page).toHaveURL(/\/preferences$/);
    await expect(page.getByTestId('prefs-section-b')).toHaveAttribute(
      'data-open',
      'true',
    );
    await expect(page.getByTestId('prefs-section-x')).toHaveAttribute(
      'data-open',
      'false',
    );

    await openPage(page, '/profile', 'profile-page');
    await page.getByTestId('profile-open-privacy').click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByTestId('privacy-page')).toBeVisible();

    await openSignedInProfile(page);
    await expect(page.getByTestId('profile-details')).toBeVisible();
    await expect(page.getByTestId('profile-security')).toBeVisible();
  });

  test('TC-UIR3-PROF-002 Your data: export downloads; clear asks first', async ({
    page,
  }) => {
    await openPage(page, '/profile', 'profile-page');
    await openSection(page, 'profile-data');
    // A guest has no account to delete: the row stays, its button is off.
    await expect(page.getByTestId('profile-delete-account')).toBeDisabled();

    const download = page.waitForEvent('download');
    await page.getByTestId('profile-export').click();
    expect((await download).suggestedFilename()).toBe('tac-to-iwxxm-export.json');
    await expect(page.getByTestId('profile-data-status')).toHaveText(
      'Your history and settings were downloaded.',
    );

    await page.getByTestId('profile-clear').click();
    const dialog = page.getByTestId('profile-clear-dialog');
    await expect(dialog).toBeVisible();
    // Escape is heard once the dialog has taken focus.
    await expect
      .poll(() => dialog.evaluate((node) => node.contains(document.activeElement)))
      .toBe(true);
    await page.keyboard.press('Escape');
    // Opposite state: the dialog was visible before Escape.
    await expect(dialog).toHaveCount(0);
  });
});

/** Open Profile signed in with the routed Supabase. */
async function openSignedInProfile(page: Page): Promise<SupabaseLog> {
  const log = await signInWithRoutedSupabase(page);
  await openPage(page, '/profile', 'profile-page');
  await expect(page.getByTestId('profile-account-in')).toBeVisible();
  await expect(page.getByTestId('profile-name')).toHaveText(
    FAKE_USER.user_metadata.name,
  );
  return log;
}

function logoutRequests(log: SupabaseLog): string[] {
  return log.requests
    .filter((entry) => new URL(entry.url).pathname === '/auth/v1/logout')
    .map((entry) => new URL(entry.url).searchParams.get('scope') ?? '');
}

test.describe('UI redesign phase 3 Profile (signed in, routed Auth)', () => {
  test('TC-UIR3-PROF-003 details: validation, then save sends the new name', async ({
    page,
  }) => {
    const log = await openSignedInProfile(page);
    await openSection(page, 'profile-details');
    await expect(page.getByTestId('profile-field-email')).toHaveValue(FAKE_USER.email);

    await page.getByTestId('profile-field-email').fill('not-an-email');
    await page.getByTestId('profile-save-details').click();
    await expect(page.getByTestId('profile-details-status')).toHaveText(
      'Enter an email address, for example name@met-office.example.',
    );
    expect(log.requests.filter((entry) => entry.method === 'PUT')).toHaveLength(0);

    await page.getByTestId('profile-field-email').fill(FAKE_USER.email);
    await page.getByTestId('profile-field-name').fill('x'.repeat(121));
    // The field stops at 120 characters, so the save goes through.
    await expect(page.getByTestId('profile-field-name')).toHaveValue('x'.repeat(120));
    await page.getByTestId('profile-field-name').fill('Bea Forecaster');
    await page.getByTestId('profile-save-details').click();
    await expect(page.getByTestId('profile-details-status')).toHaveText(
      'Details saved.',
    );
    const put = log.requests.find((entry) => entry.method === 'PUT');
    expect(put?.body).toMatchObject({
      data: { name: 'Bea Forecaster', organisation: 'Test Met Service' },
    });
    // Same email: no email change is asked for.
    expect((put?.body as Record<string, unknown>).email).toBeUndefined();
    await expect(page.getByTestId('profile-name')).toHaveText('Bea Forecaster');
  });

  test('TC-UIR3-PROF-004 change password: validation, then saved', async ({ page }) => {
    const log = await openSignedInProfile(page);
    await openSection(page, 'profile-security');
    await page.getByTestId('profile-change-password').click();

    await page.getByTestId('profile-new-password').fill('abc');
    await page.getByTestId('profile-confirm-password').fill('abc');
    await page.getByTestId('profile-save-password').click();
    await expect(page.getByTestId('profile-password-status')).toHaveText(
      'Use at least 6 characters.',
    );

    await page.getByTestId('profile-new-password').fill('e2e-only-123');
    await page.getByTestId('profile-confirm-password').fill('e2e-only-124');
    await page.getByTestId('profile-save-password').click();
    await expect(page.getByTestId('profile-password-status')).toHaveText(
      'The two passwords are not the same.',
    );
    expect(log.requests.filter((entry) => entry.method === 'PUT')).toHaveLength(0);

    await page.getByTestId('profile-confirm-password').fill('e2e-only-123');
    await page.getByTestId('profile-save-password').click();
    await expect(page.getByTestId('profile-password-changed')).toHaveText(
      'Changed just now',
    );
    const put = log.requests.find((entry) => entry.method === 'PUT');
    expect(put?.body).toMatchObject({ password: 'e2e-only-123' });
    // Other devices cannot be listed yet; the button is off.
    await expect(
      page.getByTestId('profile-other-devices').getByRole('button'),
    ).toBeDisabled();
  });

  test('TC-UIR3-PROF-005 sign out signs out this device only', async ({ page }) => {
    const log = await openSignedInProfile(page);
    await page.getByTestId('profile-sign-out').click();
    await expect(page.getByTestId('sign-in-button')).toBeVisible({ timeout: 10_000 });
    expect(logoutRequests(log)).toEqual(['local']);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), SUPABASE_SESSION_KEY),
    ).toBeNull();
  });

  test('TC-UIR3-PROF-006 sign out everywhere uses the global scope', async ({
    page,
  }) => {
    const log = await openSignedInProfile(page);
    await openSection(page, 'profile-security');
    await page.getByTestId('profile-sign-out-everywhere').click();
    await expect(page.getByTestId('sign-in-button')).toBeVisible({ timeout: 10_000 });
    expect(logoutRequests(log)).toEqual(['global']);
  });

  test('TC-UIR3-PROF-007 delete account: the real API refuses a fake token and the page says so', async ({
    page,
  }) => {
    await openSignedInProfile(page);
    const statuses: number[] = [];
    await page.route('**/api/v1/account**', async (route) => {
      const response = await route.fetch();
      statuses.push(response.status());
      await route.fulfill({ response });
    });
    await openSection(page, 'profile-data');
    await page.getByTestId('profile-delete-account').click();
    const dialog = page.getByTestId('profile-delete-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Delete');
    await page.getByTestId('profile-delete-dialog-confirm').click();
    await expect(page.getByTestId('profile-data-status')).toHaveText(
      'Your sign-in has expired. Sign in again, then delete the account.',
    );
    expect(statuses).toEqual([401]);
    // Still signed in: nothing was deleted.
    await expect(page.getByTestId('profile-account-in')).toBeVisible();
  });

  test('TC-UIR3-PROF-008 delete account success signs out', async ({ page }) => {
    const log = await openSignedInProfile(page);
    const seen: string[] = [];
    await page.route('**/api/v1/account**', async (route) => {
      seen.push(
        `${route.request().method()} ${route.request().headers().authorization ?? ''}`,
      );
      await route.fulfill({
        status: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true, deleted_work_sessions: 2 }),
      });
    });
    await openSection(page, 'profile-data');
    await page.getByTestId('profile-delete-account').click();
    await page.getByTestId('profile-delete-dialog-confirm').click();
    await expect(page.getByTestId('sign-in-button')).toBeVisible({ timeout: 10_000 });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^DELETE Bearer /);
    expect(logoutRequests(log)).toEqual(['local']);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), SUPABASE_SESSION_KEY),
    ).toBeNull();
  });
});

test.describe('UI redesign phase 3 Sign in, Create account and Reset password', () => {
  test('TC-UIR3-AUTH-001 sign in validates, shows an Auth failure, and offers its links', async ({
    page,
  }) => {
    const log = await fakeSupabaseAnonymous(page);
    await openPage(page, '/login', 'login-view');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in', exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('login-keep')).toBeChecked();
    await expect(page.getByTestId('login-organisation')).toBeDisabled();
    await expect(page.getByTestId('auth-account-adds')).toBeVisible();

    const submit = page.getByRole('button', {
      name: 'Sign in to account',
      exact: true,
    });
    await submit.click();
    await expect(page.locator('#email-error')).toHaveText('Email is required');
    await expect(page.locator('#password-error')).toHaveText('Password is required');
    await expect(page.locator('#email')).toHaveAttribute('aria-invalid', 'true');

    await fillFields(page, { '#email': 'not-an-email', '#password': 'abc' });
    await submit.click();
    await expect(page.locator('#email-error')).toHaveText(
      'Please enter a valid email address',
    );
    await expect(page.locator('#password-error')).toHaveText(
      'Password must be at least 6 characters',
    );
    expect(log.requests).toHaveLength(0);

    await fillFields(page, {
      '#email': 'nobody@met-office.example',
      '#password': 'e2e-wrong-pass',
    });
    await submit.click();
    await expect(page.getByTestId('login-error')).toHaveText(
      'Invalid login credentials',
    );
    expect(log.requests.map((entry) => new URL(entry.url).pathname)).toEqual([
      '/auth/v1/token',
    ]);

    await page.getByTestId('login-forgot').click();
    await expect(page.getByTestId('reset-view')).toBeVisible();
    await page.getByRole('link', { name: 'Back to login', exact: true }).click();
    await page.getByTestId('login-create').click();
    await expect(page.getByTestId('register-view')).toBeVisible();
  });

  for (const width of [390, 1440]) {
    test(`TC-UIR3-AUTH-002 sign in layout at ${width}px: form first, panels beside or below`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openPage(page, '/login', 'login-view');
      const form = await page
        .getByRole('region', { name: 'Sign in', exact: true })
        .boundingBox();
      const adds = await page.getByTestId('auth-account-adds').boundingBox();
      expect(form && adds).toBeTruthy();
      if (width >= 1280) {
        expect(adds!.x).toBeGreaterThan(form!.x + form!.width - 1);
      } else {
        expect(adds!.y).toBeGreaterThan(form!.y + form!.height - 1);
      }
      const sizes = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
      }));
      expect(sizes.scroll).toBeLessThanOrEqual(sizes.inner);
    });
  }

  test('TC-UIR3-AUTH-003 create account validates every field', async ({ page }) => {
    const log = await fakeSupabaseAnonymous(page);
    await openPage(page, '/register', 'register-view');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Create account', exact: true }),
    ).toBeVisible();
    const submit = page.getByRole('button', { name: 'Create account', exact: true });

    // The terms box is required by the browser before anything is checked.
    await submit.click();
    expect(
      await page
        .locator('#terms')
        .evaluate((node) => (node as HTMLInputElement).validity.valueMissing),
    ).toBe(true);
    await page.locator('#terms').check();

    await submit.click();
    await expect(page.locator('#email-error')).toHaveText('Email is required');
    await expect(page.locator('#password-error')).toHaveText('Password is required');
    await expect(page.locator('#confirmPassword-error')).toHaveText(
      'Please confirm your password',
    );

    await fillFields(page, {
      '#email': 'bad',
      '#password': 'e2e-only-123',
      '#confirmPassword': 'e2e-only-999',
    });
    await submit.click();
    // `type=email` stops the browser before the form checks run.
    await page.locator('#email').fill('new@met-office.example');
    await submit.click();
    await expect(page.locator('#confirmPassword-error')).toHaveText(
      'Passwords do not match',
    );
    // Opposite state: "Email is required" showed after the empty submit above.
    await expect(page.locator('#email-error')).toHaveCount(0);
    expect(log.requests).toHaveLength(0);

    await page.getByRole('link', { name: 'Go to login page', exact: true }).click();
    await expect(page.getByTestId('login-view')).toBeVisible();
  });

  test('TC-UIR3-AUTH-004 reset password asks for an email, then confirms the request', async ({
    page,
  }) => {
    const log = await fakeSupabaseAnonymous(page);
    await openPage(page, '/reset-password', 'reset-view');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reset password', exact: true }),
    ).toBeVisible();
    const submit = page.getByRole('button', { name: 'Send reset email', exact: true });
    await submit.click();
    expect(
      await page
        .locator('#email')
        .evaluate((node) => (node as HTMLInputElement).validity.valueMissing),
    ).toBe(true);
    expect(log.requests).toHaveLength(0);

    await page.locator('#email').fill('operator@met-office.example');
    await submit.click();
    await expect(
      page.getByText('Password reset email sent! Check your inbox.'),
    ).toBeVisible();
    expect(log.requests.map((entry) => new URL(entry.url).pathname)).toEqual([
      '/auth/v1/recover',
    ]);
    await expect(page.locator('#email')).toHaveValue('');
  });
});
