/**
 * T7.1 — F31 hybrid sessions live Playwright (UJ-045..047 / TC-F31-*).
 *
 * Spec: docs/test-plan.md TC-F31-001..006; S038 / EV-031.
 * Provisional DOKS: `make test-live-e2e-doks-provisional` (D-S038-t63-waive).
 * Phase 3: TC-F31-005 reads the Privacy page (the settings dialog is gone).
 * [Corpus: fr FR-100]
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConvertDownloadsTab,
  dismissPrivacyNoticeIfPresent,
  E2E_SUPABASE_ANON_KEY,
  E2E_SUPABASE_URL,
  E2E_USER_EMAIL,
  E2E_USER_PASSWORD,
  fillManualTac,
  loginAccessTokenViaSupabase,
  loginAsE2EUser,
  openPublicConverter,
  playwrightApiFetch,
  seedLocalWorkSession,
} from './playwright-e2e-helpers';

const SAMPLE_METAR =
  'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990';

test.describe('T7.1 — F31 hybrid sessions (UJ-045..047)', () => {
  test('API /auth/login returns 404 after FE-direct cutover (F31)', async ({
    request,
  }) => {
    const login = await playwrightApiFetch(request, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: { email: 'a@b.com', password: 'x' },
      timeout: 15_000,
    });
    expect(login.status()).toBe(404);
  });

  test('TC-F31-001/002: public convert + guest loss notice (UJ-045)', async ({
    page,
  }) => {
    const authHeaders: string[] = [];
    await page.route('**/api/v1/convert', async (route) => {
      const header = route.request().headers().authorization;
      if (header) {
        authHeaders.push(header);
      }
      await route.continue();
    });

    await openPublicConverter(page);
    await expect(page.getByTestId('sign-in-button')).toBeVisible();
    // Opposite state: the notice is visible after unsaved guest TAC.
    await expect(page.getByTestId('guest-loss-notice')).toHaveCount(0);

    await fillManualTac(page, 'METAR KJFK');
    await expect(page.getByTestId('guest-loss-notice')).toBeVisible();
    await expect(page.getByTestId('guest-loss-notice')).toContainText(
      /Progress may be lost without signing in/i,
    );

    await convertManualMetar(page, SAMPLE_METAR);
    await openConvertDownloadsTab(page, 30_000);
    expect(authHeaders).toEqual([]);
    await expect(page.getByTestId('guest-loss-notice')).toBeVisible();
  });

  test('TC-F31-003: Auth session gates work-sessions; convert stays public', async ({
    request,
  }) => {
    const convert = await playwrightApiFetch(request, '/api/v1/convert', {
      method: 'POST',
      multipart: {
        manual_text: SAMPLE_METAR,
        product: 'METAR',
      },
      timeout: 45_000,
    });
    expect(convert.status()).toBeLessThan(500);
    expect([200, 422]).toContain(convert.status());

    const unauth = await playwrightApiFetch(request, '/api/v1/work-sessions', {
      method: 'GET',
      timeout: 15_000,
    });
    expect(unauth.status()).toBe(401);

    test.skip(
      !E2E_USER_EMAIL ||
        !E2E_USER_PASSWORD ||
        !E2E_SUPABASE_URL ||
        !E2E_SUPABASE_ANON_KEY,
      'E2E_USER_* + Supabase URL/anon key required for Auth session CRUD',
    );

    const token = await loginAccessTokenViaSupabase(
      request,
      E2E_USER_EMAIL,
      E2E_USER_PASSWORD,
    );
    expect(token.length).toBeGreaterThan(20);

    const sessions = await playwrightApiFetch(request, '/api/v1/work-sessions', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      timeout: 20_000,
    });
    expect(sessions.status()).toBe(200);
  });

  test('TC-F31-004: login UI + auto-upload local draft toast (UJ-046)', async ({
    page,
  }) => {
    test.skip(
      !E2E_USER_EMAIL || !E2E_USER_PASSWORD,
      'E2E_USER_* / ADMIN_* required for login auto-upload',
    );

    await openPublicConverter(page);
    const draftId = `e2e-f31-${Date.now()}`;
    await seedLocalWorkSession(page, {
      id: draftId,
      product: 'METAR',
      status: 'draft',
      title: 'F31 e2e draft',
      manual_tac: SAMPLE_METAR,
      pending_files: [],
      converted_results: [],
      errors: [],
      issues: [],
      conversion_params: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
    });

    await loginAsE2EUser(page);
    await expect(page.getByText(/Uploaded .* local draft/i)).toBeVisible({
      timeout: 30_000,
    });
  });

  test('TC-F31-005: Privacy discloses the sign-in session and where history is kept', async ({
    page,
  }) => {
    await openPublicConverter(page);
    // Phase 3: the privacy settings dialog is gone; the footer opens Privacy.
    // Its guest work-history switch is gone too (history always stays in
    // this browser for a guest). [Corpus: fr FR-100]
    await page.getByTestId('footer-privacy').click();
    const essential = page.getByTestId('privacy-essential');
    await expect(essential).toBeVisible();
    await essential.getByText('What is collected').click();
    await expect(essential).toContainText(
      'Sign-in session, your preferences, and your consent choice.',
    );
    await expect(essential).toContainText(
      'Reports in History stay in this browser unless you sign in.',
    );
    await essential.getByText('What is collected').click();
    // Opposite state: the details were open before the second click.
    await expect(essential.getByText('Sign-in session, your preferences')).toBeHidden();
  });

  test('TC-F31-006 smoke: optional Sign in entry from guest notice', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await fillManualTac(page, 'METAR KJFK');
    await expect(page.getByTestId('guest-loss-notice')).toBeVisible();
    await page
      .getByTestId('guest-loss-notice')
      .getByRole('button', { name: 'Sign in', exact: true })
      .click();
    await expect(page.getByTestId('login-view')).toBeVisible();
    // Sign in has no guest button in the redesign: the menu goes back to Convert.
    await page.getByTestId('shell-nav-converter').click();
    // targets the TAC to IWXXM heading
    await expect(page.getByRole('heading', { name: /^TAC to IWXXM$/ })).toBeVisible();
    await dismissPrivacyNoticeIfPresent(page);
  });
});
