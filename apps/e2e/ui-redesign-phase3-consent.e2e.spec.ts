/**
 * UI redesign phase 3 — first-visit consent banner against the real API.
 *
 * Proves that the banner asks once; that No thanks records a refusal on the
 * server and the page never posts usage events; that Allow analytics sends
 * page views with no report text, station ids or email; that Choose and
 * Reject all store each combination; that a later change on Privacy is
 * enforced by the server (403); that a reload does not ask again; and that
 * a Do Not Track signal hides the banner and nothing is sent.
 *
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17] [Corpus: api §Privacy]
 * [Corpus: ui-style §Consent banner] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page, type Request } from '@playwright/test';

import {
  SLOW_MACHINE,
  expect,
  KEYS,
  baseUrl,
  browserClientId,
  exportFor,
  passPrivacyCallsWithRetry,
  privacyApi,
  storageWithoutConsent,
  storedJson,
  usageEvent,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 150_000 });

test.use({ storageState: storageWithoutConsent(baseUrl()) });
// The shared local API limits consent calls to 20 a minute; retries can wait.

/** Every request the page makes, for "never sent" checks. */
function recordRequests(page: Page): Request[] {
  const seen: Request[] = [];
  page.on('request', (request) => seen.push(request));
  return seen;
}

function privacyCalls(seen: Request[], path: string): Request[] {
  return seen.filter(
    (request) => new URL(request.url()).pathname === `/api/v1/privacy${path}`,
  );
}

async function openConvert(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('consent-banner')).toBeVisible({ timeout: 20_000 });
}

/** Click a banner answer and wait for the server to record it. */
async function answer(page: Page, click: () => Promise<void>): Promise<void> {
  // Long wait: a 429 from the shared API is retried every 15 s.
  const recorded = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/privacy/consent') &&
      response.request().method() === 'POST',
    { timeout: 90_000 },
  );
  await click();
  expect((await recorded).status()).toBe(201);
}

test.describe('UI redesign phase 3 consent banner', () => {
  test('TC-UIR3-CONSENT-001 No thanks: refusal on the server and no usage events sent', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    const seen = recordRequests(page);
    await openConvert(page);
    const banner = page.getByTestId('consent-banner');
    await expect(banner.getByRole('heading')).toHaveText(
      'Can we count how the app is used?',
    );

    await answer(page, () =>
      banner.getByRole('button', { name: 'No thanks', exact: true }).click(),
    );
    await expect(page.getByTestId('consent-done')).toContainText(
      'Analytics is off. Nothing is sent.',
    );
    // The answer buttons are gone: focus moves to the confirmation line.
    await expect(page.getByTestId('consent-done')).toBeFocused();
    // Opposite state: the question was on the page before the answer.
    await expect(banner).toHaveCount(0);
    expect(await storedJson(page, KEYS.consent)).toMatchObject({
      analytics: false,
      errorReports: false,
      source: 'banner',
    });

    const clientId = await browserClientId(page);
    const copy = await exportFor(request, clientId);
    expect(copy.consent_history[0]).toMatchObject({
      analytics: false,
      error_reports: false,
      source: 'banner',
    });
    expect(copy.usage_events).toEqual([]);

    // Browse: still nothing goes to /events, even after the flush delay.
    await page.getByTestId('shell-nav-catalog').click();
    await page.getByTestId('lint-validation-catalog-search').fill('cloud');
    await page.getByTestId('shell-nav-dictionary').click();
    await page.getByTestId('shell-tool-help').click();
    await page.waitForTimeout(3_000);
    expect(privacyCalls(seen, '/events')).toHaveLength(0);
    expect(privacyCalls(seen, '/error-reports')).toHaveLength(0);
    expect((await exportFor(request, clientId)).usage_events).toEqual([]);
  });

  test('TC-UIR3-CONSENT-002 Allow analytics: page views reach the server without report text or email', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await openConvert(page);
    await answer(page, () =>
      page
        .getByTestId('consent-banner')
        .getByRole('button', { name: 'Allow analytics', exact: true })
        .click(),
    );
    await expect(page.getByTestId('consent-done')).toContainText(
      'Usage analytics is on.',
    );
    const clientId = await browserClientId(page);

    const sent = page.waitForResponse(
      (response) => response.url().includes('/api/v1/privacy/events'),
      { timeout: 90_000 },
    );
    await page.getByTestId('shell-nav-catalog').click();
    // Report text and an email typed into a search must never be sent.
    await page
      .getByTestId('lint-validation-catalog-search')
      .fill('METAR TTPP 021200Z 09010KT a@b.co');
    await page.getByTestId('shell-nav-dictionary').click();
    await page.getByTestId('code-name-dictionary-search').fill('TTPP');
    expect((await sent).status()).toBe(202);

    await expect
      .poll(
        async () => {
          const copy = await exportFor(request, clientId);
          return copy.usage_events.filter((event) => event.name === 'page_view').length;
        },
        { timeout: 20_000 },
      )
      .toBeGreaterThanOrEqual(2);
    const copy = await exportFor(request, clientId);
    const pages = copy.usage_events.map((event) => event.page);
    expect(pages).toEqual(expect.arrayContaining(['/rule-catalogs', '/code-names']));
    const allowed = new Set([
      'name',
      'page',
      'occurred_at',
      'received_at',
      'product',
      'duration_ms',
      'viewport_w',
      'viewport_h',
      'browser',
    ]);
    for (const event of copy.usage_events) {
      for (const key of Object.keys(event)) {
        expect(allowed.has(key), `unexpected event field ${key}`).toBe(true);
      }
    }
    const text = JSON.stringify(copy.usage_events);
    expect(text).not.toContain('TTPP');
    expect(text).not.toContain('09010KT');
    expect(text).not.toContain('@');
    expect(text).not.toContain('METAR ');
  });

  const COMBINATIONS = [
    { usage: false, errors: false, line: 'Analytics is off. Nothing is sent.' },
    { usage: true, errors: false, line: 'Usage analytics is on.' },
    { usage: false, errors: true, line: 'Error reports are on.' },
    { usage: true, errors: true, line: 'Usage analytics and error reports are on.' },
  ] as const;

  for (const combo of COMBINATIONS) {
    test(`TC-UIR3-CONSENT-003 Choose usage=${combo.usage} errors=${combo.errors} is stored and recorded`, async ({
      page,
      request,
    }) => {
      await passPrivacyCallsWithRetry(page);
      await openConvert(page);
      const banner = page.getByTestId('consent-banner');
      await banner.getByRole('button', { name: 'Choose', exact: true }).click();
      const choose = page.getByTestId('consent-choose');
      await expect(choose).toBeVisible();
      // The Choose button is gone: focus moves to the first choice.
      await expect(page.getByTestId('consent-usage')).toBeFocused();
      // Both start off; Essential is on and cannot change.
      await expect(page.getByTestId('consent-usage')).not.toBeChecked();
      await expect(page.getByTestId('consent-errors')).not.toBeChecked();
      const essential = choose
        .locator('label')
        .filter({ hasText: /^Essential/ })
        .locator('input[type="checkbox"]');
      await expect(essential).toBeDisabled();
      await expect(essential).toBeChecked();

      if (combo.usage) {
        await page.getByTestId('consent-usage').check();
      }
      if (combo.errors) {
        await page.getByTestId('consent-errors').check();
      }
      await answer(page, () =>
        choose.getByRole('button', { name: 'Save my choice', exact: true }).click(),
      );
      await expect(page.getByTestId('consent-done')).toContainText(combo.line);
      await expect(page.getByTestId('consent-done')).toBeFocused();
      expect(await storedJson(page, KEYS.consent)).toMatchObject({
        analytics: combo.usage,
        errorReports: combo.errors,
      });
      const copy = await exportFor(request, await browserClientId(page));
      expect(copy.consent_history[0]).toMatchObject({
        analytics: combo.usage,
        error_reports: combo.errors,
        source: 'banner',
      });
    });
  }

  test('TC-UIR3-CONSENT-004 Reject all turns both off even after ticking them', async ({
    page,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await openConvert(page);
    await page
      .getByTestId('consent-banner')
      .getByRole('button', { name: 'Choose', exact: true })
      .click();
    await page.getByTestId('consent-usage').check();
    await page.getByTestId('consent-errors').check();
    await answer(page, () =>
      page
        .getByTestId('consent-choose')
        .getByRole('button', { name: 'Reject all', exact: true })
        .click(),
    );
    await expect(page.getByTestId('consent-done')).toContainText(
      'Analytics is off. Nothing is sent.',
    );
    expect(await storedJson(page, KEYS.consent)).toMatchObject({
      analytics: false,
      errorReports: false,
    });
  });

  test('TC-UIR3-CONSENT-005 change later on Privacy: the server refuses events after the switch goes off', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await openConvert(page);
    await answer(page, () =>
      page
        .getByTestId('consent-banner')
        .getByRole('button', { name: 'Allow analytics', exact: true })
        .click(),
    );
    const clientId = await browserClientId(page);

    // Positive control: with analytics on, a direct post is accepted.
    const accepted = await privacyApi(request, 'POST', '/events', {
      client_id: clientId,
      events: [usageEvent()],
    });
    expect(accepted.status()).toBe(202);

    await page
      .getByTestId('consent-done')
      .getByRole('link', { name: 'Change in Privacy', exact: true })
      .click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByTestId('privacy-verdict')).toHaveText(
      'Usage analytics is on',
    );
    const usage = page.getByRole('switch', { name: 'Usage analytics', exact: true });
    await expect(usage).toHaveAttribute('aria-checked', 'true');

    await answer(page, () => usage.click());
    await expect(usage).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('privacy-verdict')).toHaveText('Analytics is off');
    await expect(page.getByTestId('privacy-record-line')).toHaveText(
      'You said no to analytics.',
    );

    const refused = await privacyApi(request, 'POST', '/events', {
      client_id: clientId,
      events: [usageEvent()],
    });
    expect(refused.status()).toBe(403);
    expect(await refused.json()).toEqual({
      detail: { code: 'analytics_consent_required' },
    });
  });

  test('TC-UIR3-CONSENT-006 the banner does not ask again after a reload', async ({
    page,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await openConvert(page);
    await answer(page, () =>
      page
        .getByTestId('consent-banner')
        .getByRole('button', { name: 'No thanks', exact: true })
        .click(),
    );
    // Opposite state: the confirmation line shows until Close is pressed.
    await expect(page.getByTestId('consent-done')).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByTestId('consent-done')).toHaveCount(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1_000);
    // Opposite state: openConvert saw the banner on the first visit.
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
    await page.goto('/help', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('help-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
  });

  test('TC-UIR3-CONSENT-007 Do Not Track: no banner and nothing sent', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' });
    });
    const seen = recordRequests(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(2_500);
    // Opposite state: the same browser without the signal is asked (checked next).
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
    const withoutSignal = await page.context().newPage();
    await openConvert(withoutSignal);
    await withoutSignal.close();

    await page.goto('/rule-catalogs', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible({
      timeout: 20_000,
    });
    await page.goto('/privacy', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('privacy-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('privacy-dnt')).toContainText('detected');
    await expect(page.getByTestId('privacy-record-line')).toHaveText(
      'You have not chosen yet, so nothing is sent.',
    );
    await expect(page.getByTestId('privacy-verdict')).toHaveText('Analytics is off');
    await page.waitForTimeout(2_500);
    expect(
      seen.filter((request) => request.url().includes('/api/v1/privacy/')),
    ).toHaveLength(0);
    expect(await storedJson(page, KEYS.consent)).toBeNull();
  });
});
