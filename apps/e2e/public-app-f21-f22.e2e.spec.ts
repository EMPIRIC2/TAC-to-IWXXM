/**
 * T7.1 — Public app F21/F22 Playwright smoke (UJ-001/033 + Auth-gone + privacy).
 *
 * Spec: docs/test-plan.md TC-F21-auth-gone, TC-F22-001..003, TC-004;
 * docs/user-journeys.md UJ-001 / UJ-033; S023 / EV-017.
 *
 * Phase 3: the F22 privacy notice and privacy settings dialog are replaced by
 * the consent banner and the Privacy page; TC-F22-001..003 check those.
 * [Corpus: fr FR-100]
 */
import { expect, test } from '@playwright/test';
import {
  convertManualMetar,
  openConvertDownloadsTab,
  openConvertIwxxmTab,
  openPublicConverter,
  openSignInFormThenReturn,
  playwrightApiFetch,
} from './playwright-e2e-helpers';

const SAMPLE_METAR =
  'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990';
const LOWER_ST_MAARTEN = 'metar tncm 081200z 14006kt 9999 few020 28/24 q1013=';

test.describe('T7.1 — Public app + privacy (F21/F22)', () => {
  test('UJ-001: public convert without JWT (optional Sign in OK)', async ({ page }) => {
    const authHeaders: string[] = [];
    await page.route('**/api/v1/convert', async (route) => {
      const header = route.request().headers().authorization;
      if (header) {
        authHeaders.push(header);
      }
      await route.continue();
    });

    await openPublicConverter(page);
    await openSignInFormThenReturn(page);
    // Opposite state: the email field is on the sign-in form.
    await expect(page.locator('#email')).toHaveCount(0);

    await convertManualMetar(page, SAMPLE_METAR);
    await openConvertDownloadsTab(page, 15_000);
    expect(authHeaders).toEqual([]);
  });

  test('TC-F6-055: lowercase St Maarten METAR converts on the public page', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await convertManualMetar(page, LOWER_ST_MAARTEN);
    await openConvertIwxxmTab(page, 15_000);
    const results = page.getByTestId('convert-result');
    await expect(results).not.toContainText(/no METAR\/SPECI report found/i);
    await expect(page.getByTestId('iwxxm-preview-xml')).toContainText(/TNCM/i);
  });

  test('TC-F22-001: first-visit consent banner; Privacy discloses browser storage', async ({
    page,
  }) => {
    // The seeded storage answers the banner; remove that answer once so this
    // visit is a first visit (a reload keeps the operator's answer).
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-consent-cleared') !== '1') {
        sessionStorage.setItem('e2e-consent-cleared', '1');
        localStorage.removeItem('tac-to-iwxxm.consent');
      }
    });
    // The banner answer is recorded on the API; it is not under test here.
    await page.route('**/api/v1/privacy/**', (route) =>
      route.fulfill({
        status: 201,
        headers: { 'Access-Control-Allow-Origin': '*' },
        contentType: 'application/json',
        body: '{}',
      }),
    );
    await page.goto('/');
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });

    const banner = page.getByTestId('consent-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('We never collect report text');
    await banner.getByRole('button', { name: 'No thanks', exact: true }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    // Opposite state: the banner was visible before the answer.
    await expect(banner).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });
    // Opposite state: the same banner was visible before the answer.
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);

    // History storage (IndexedDB) is disclosed under Essential on Privacy.
    await page.getByTestId('footer-privacy').click();
    const essential = page.getByTestId('privacy-essential');
    await essential.getByText('What is collected').click();
    await expect(essential).toContainText(
      'Reports in History stay in this browser unless you sign in.',
    );
  });

  test('TC-F22-002: Privacy opens from the footer and discloses storage', async ({
    page,
  }) => {
    await openPublicConverter(page);

    // The footer link opens the Privacy page (the settings dialog is gone).
    await page.getByTestId('footer-privacy').click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByTestId('privacy-page')).toBeVisible();
    await expect(page.getByTestId('privacy-essential')).toContainText('Always on');
    // Essential storage has no switch; the two optional categories do.
    await expect(page.getByTestId('privacy-essential').getByRole('switch')).toHaveCount(
      0,
    );
    await expect(
      page.getByRole('switch', { name: 'Usage analytics', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('switch', { name: 'Error reports', exact: true }),
    ).toBeVisible();
  });

  test('TC-F22-003: GPC signal is detected; the banner does not ask', async ({
    page,
    context,
  }) => {
    // The same first visit without the signal does ask.
    const plain = await context.newPage();
    await plain.addInitScript(() => {
      localStorage.removeItem('tac-to-iwxxm.consent');
    });
    await plain.goto('/');
    await expect(plain.getByTestId('consent-banner')).toBeVisible({ timeout: 20_000 });
    await plain.close();

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'globalPrivacyControl', {
        configurable: true,
        get: () => true,
      });
      if (sessionStorage.getItem('e2e-consent-cleared') !== '1') {
        sessionStorage.setItem('e2e-consent-cleared', '1');
        localStorage.removeItem('tac-to-iwxxm.consent');
      }
    });

    await page.goto('/');
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });
    // No stored answer, but the browser signal means the app does not ask.
    await page.waitForTimeout(1_000);
    // Opposite state: the banner was visible above without the signal.
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);

    await page.getByTestId('footer-privacy').click();
    await expect(page.getByTestId('privacy-dnt')).toContainText('detected');
    await expect(page.getByTestId('privacy-verdict')).toHaveText('Analytics is off');
  });

  test('TC-F31-003: API /auth/login is gone (FE-direct Auth)', async ({ request }) => {
    const response = await playwrightApiFetch(request, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: { email: 'x@y.z', password: 'nope' },
      timeout: 15_000,
    });
    expect(response.status()).toBe(404);
  });
});
