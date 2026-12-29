/**
 * T7.1 — Public app F21/F22 Playwright smoke (UJ-001/033 + Auth-gone + privacy).
 *
 * Spec: docs/test-plan.md TC-F21-auth-gone, TC-F22-001..002, TC-004;
 * docs/user-journeys.md UJ-001 / UJ-033; S023 / EV-017.
 *
 * Usage analytics, error reports and the consent prompt are removed; the
 * Privacy page is plain text. [Corpus: fr FR-049 FR-102]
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

  test('TC-F22-001: the app asks for no analytics choice and calls no privacy route', async ({
    page,
  }) => {
    const calls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/privacy')) {
        calls.push(request.url());
      }
    });
    await openPublicConverter(page);
    await convertManualMetar(page, SAMPLE_METAR);
    // Opposite state: the page is loaded and a conversion ran.
    await openConvertDownloadsTab(page, 15_000);
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
    expect(calls).toEqual([]);
  });

  test('TC-F22-002: Privacy opens from the footer and says what is stored', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('footer-privacy').click();
    await expect(page).toHaveURL(/\/privacy$/);
    const privacy = page.getByTestId('privacy-page');
    await expect(privacy).toContainText('There are no usage analytics.');
    await expect(privacy).toContainText(
      'They stay in this browser unless you sign in.',
    );
    await page.getByTestId('privacy-manage').click();
    await expect(page.getByTestId('profile-page')).toBeVisible();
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
