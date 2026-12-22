/**
 * UI redesign phase 3 — Privacy page export and delete, end to end against
 * the real API, and the error-report path with scrubbing.
 *
 * Proves that Request downloads a JSON copy holding the events the page
 * sent; that Delete asks first (Escape cancels), then the verdict says the
 * data is deleted and the server export has empty lists; and that an
 * uncaught error with report text and an email is stored scrubbed.
 *
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17] [Corpus: api §Privacy]
 * [Corpus: ui-style §Privacy] [Corpus: tests TC-UIR3-009]
 */
import { readFileSync } from 'node:fs';

import { test, type Page } from '@playwright/test';

import {
  SLOW_MACHINE,
  expect,
  baseUrl,
  browserClientId,
  exportFor,
  passPrivacyCallsWithRetry,
  privacyApi,
  storageWithoutConsent,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 180_000 });

test.use({ storageState: storageWithoutConsent(baseUrl()) });

/** Answer the banner and wait for the server to record the choice. */
async function chooseOnBanner(
  page: Page,
  usage: boolean,
  errors: boolean,
): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const banner = page.getByTestId('consent-banner');
  await expect(banner).toBeVisible({ timeout: 20_000 });
  // Long wait: a 429 from the shared API is retried every 15 s.
  const recorded = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/privacy/consent') &&
      response.request().method() === 'POST',
    { timeout: 90_000 },
  );
  if (usage && !errors) {
    await banner.getByRole('button', { name: 'Allow analytics', exact: true }).click();
  } else {
    await banner.getByRole('button', { name: 'Choose', exact: true }).click();
    if (usage) {
      await page.getByTestId('consent-usage').check();
    }
    if (errors) {
      await page.getByTestId('consent-errors').check();
    }
    await page.getByRole('button', { name: 'Save my choice', exact: true }).click();
  }
  expect((await recorded).status()).toBe(201);
}

/** Browse two pages and wait until the server accepted a batch of events. */
async function browseAndSend(page: Page): Promise<void> {
  const sent = page.waitForResponse(
    (response) => response.url().includes('/api/v1/privacy/events'),
    { timeout: 90_000 },
  );
  await page.getByTestId('shell-nav-catalog').click();
  await page.getByTestId('shell-nav-dictionary').click();
  expect((await sent).status()).toBe(202);
}

test.describe('UI redesign phase 3 privacy export and delete', () => {
  test('TC-UIR3-PRIV-001 Request downloads a JSON copy with the events sent', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await chooseOnBanner(page, true, false);
    await browseAndSend(page);
    const clientId = await browserClientId(page);

    await page
      .getByTestId('consent-done')
      .getByRole('link', { name: 'Change in Privacy', exact: true })
      .click();
    await expect(page.getByTestId('privacy-page')).toBeVisible();
    await expect(page.getByTestId('privacy-record-line')).toHaveText(
      'You allowed usage analytics only.',
    );

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('privacy-export').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('tac-to-iwxxm-privacy-data.json');
    const copy = JSON.parse(readFileSync(await download.path(), 'utf8')) as {
      client_id: string;
      usage_events: { name: string; page: string }[];
      consent_history: unknown[];
      error_reports: unknown[];
    };
    expect(copy.client_id).toBe(clientId);
    expect(copy.usage_events.length).toBeGreaterThan(0);
    expect(copy.usage_events.some((event) => event.name === 'page_view')).toBe(true);
    expect(copy.consent_history.length).toBeGreaterThan(0);
    await expect(page.getByTestId('privacy-status')).toContainText(
      `A copy was downloaded: ${copy.usage_events.length} usage events`,
    );
    // The file matches what the server holds now.
    const server = await exportFor(request, clientId);
    expect(server.usage_events.length).toBeGreaterThanOrEqual(copy.usage_events.length);
  });

  test('TC-UIR3-PRIV-002 Delete asks first; Escape cancels; confirm deletes on the server', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await chooseOnBanner(page, true, false);
    await browseAndSend(page);
    const clientId = await browserClientId(page);
    expect((await exportFor(request, clientId)).usage_events.length).toBeGreaterThan(0);

    await page.goto('/privacy', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('privacy-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('privacy-verdict')).toHaveText(
      'Usage analytics is on',
    );

    await page.getByTestId('privacy-delete').click();
    const dialog = page.getByTestId('privacy-delete-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Delete your analytics data?');
    // Escape is heard once the dialog has taken focus.
    await expect
      .poll(() => dialog.evaluate((node) => node.contains(document.activeElement)))
      .toBe(true);
    await page.keyboard.press('Escape');
    // Opposite state: the dialog was visible before Escape.
    await expect(dialog).toHaveCount(0);
    // Opposite state: Escape changed nothing.
    await expect(page.getByTestId('privacy-verdict')).toHaveText(
      'Usage analytics is on',
    );
    expect((await exportFor(request, clientId)).usage_events.length).toBeGreaterThan(0);

    await page.getByTestId('privacy-delete').click();
    const deleted = page.waitForResponse(
      (response) => response.url().includes('/api/v1/privacy/delete'),
      { timeout: 90_000 },
    );
    await page.getByTestId('privacy-delete-dialog-confirm').click();
    expect((await deleted).status()).toBe(200);
    await expect(page.getByTestId('privacy-verdict')).toHaveText(
      'Your analytics data is deleted',
    );
    await expect(
      page.getByRole('switch', { name: 'Usage analytics', exact: true }),
    ).toHaveAttribute('aria-checked', 'false');
    await expect(
      page.getByRole('switch', { name: 'Error reports', exact: true }),
    ).toHaveAttribute('aria-checked', 'false');

    const after = await exportFor(request, clientId);
    expect(after.usage_events).toEqual([]);
    expect(after.error_reports).toEqual([]);
    expect(after.consent_history[0]).toMatchObject({
      analytics: false,
      error_reports: false,
      source: 'delete',
    });
  });

  test('TC-UIR3-PRIV-003 an uncaught error is stored without report text or email', async ({
    page,
    request,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await chooseOnBanner(page, false, true);
    const clientId = await browserClientId(page);

    const reported = page.waitForResponse((response) =>
      response.url().includes('/api/v1/privacy/error-reports'),
    );
    await page.evaluate(() =>
      setTimeout(() => {
        throw new Error('boom METAR TTPP 021200Z 09010KT a@b.co');
      }),
    );
    expect((await reported).status()).toBe(202);

    const copy = await exportFor(request, clientId);
    expect(copy.error_reports.length).toBe(1);
    const stored = copy.error_reports[0] as {
      message: string;
      stack: string | null;
      page: string;
    };
    expect(stored.message).toContain('boom');
    expect(stored.message).toContain('[email]');
    expect(stored.message).toContain('[report text removed]');
    const text = JSON.stringify(copy.error_reports);
    expect(text).not.toContain('a@b.co');
    expect(text).not.toContain('TTPP');
    expect(text).not.toContain('021200Z');
    // Usage analytics stayed off, so no events were stored.
    expect(copy.usage_events).toEqual([]);

    // The server scrubs too: an unscrubbed direct post is stored clean.
    const direct = await privacyApi(request, 'POST', '/error-reports', {
      client_id: clientId,
      kind: 'TypeError',
      message: 'raw METAR TTPP 021200Z 09010KT x@y.org',
      page: '/',
      occurred_at: new Date().toISOString(),
    });
    expect(direct.status()).toBe(202);
    const again = JSON.stringify((await exportFor(request, clientId)).error_reports);
    expect(again).not.toContain('x@y.org');
    expect(again).not.toContain('09010KT');
  });

  test('TC-UIR3-PRIV-004 Turn all off on Privacy turns both switches off', async ({
    page,
  }) => {
    await passPrivacyCallsWithRetry(page);
    await chooseOnBanner(page, true, true);
    await page.goto('/privacy', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('privacy-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('privacy-verdict')).toHaveText(
      'Usage analytics and error reports are on',
    );
    // The page also reads the consent (GET, 200): wait for the write.
    const recorded = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/privacy/consent') &&
        response.request().method() === 'POST',
      { timeout: 90_000 },
    );
    await page.getByTestId('privacy-all-off').click();
    expect((await recorded).status()).toBe(201);
    await expect(page.getByTestId('privacy-verdict')).toHaveText('Analytics is off');
    // Opposite state: the button was on the page to be clicked above.
    await expect(page.getByTestId('privacy-all-off')).toHaveCount(0);
  });
});
