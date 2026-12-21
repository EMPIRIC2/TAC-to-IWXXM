/**
 * Beta WIS2 setup page (`/wis2-setup`) in a real browser against the local
 * API and Postgres.
 *
 * Proves that a guest sees the lock panel; that a signed-in operator can
 * open and close the steps (mouse and keyboard), fill in the centre with
 * inline checks, see that sign-in details are not collected, choose what to
 * publish, read the topics the API builds (recommended data only, no SIGMET
 * leaf), see the core data policy warning, save and keep the values after a
 * reload; that the leave-site dialog guards the WMO link; and that the API
 * refuses credentials (422) and guests (401).
 *
 * WIS2 is a supplementary channel; it does not replace IWXXM over AMHS.
 * [Corpus: dissemination-posture] [Corpus: fr FR-097] [Corpus: api]
 * [Corpus: tests TC-BETA-WIS2-001..008]
 */
import { randomUUID } from 'node:crypto';

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import {
  BETA_API,
  betaAuthAvailable,
  mintBetaToken,
  seedBetaDisplay,
  signInBeta,
} from './playwright-beta-auth';

/**
 * Call the local API. The local API restarts when its source changes, so a
 * call gets a longer wait and one retry.
 */
async function wis2Api(
  request: APIRequestContext,
  method: 'GET' | 'PATCH' | 'DELETE',
  options: { token?: string; data?: unknown } = {},
) {
  const call = () =>
    request.fetch(`${BETA_API}/api/v1/wis2-setup`, {
      method,
      headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      data: options.data,
      timeout: 30_000,
    });
  try {
    return await call();
  } catch {
    return call();
  }
}

/** Open the page signed in as a new operator. */
async function openSignedIn(page: Page): Promise<string> {
  await seedBetaDisplay(page);
  const token = await signInBeta(page, randomUUID());
  await page.goto('/wis2-setup', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('wis2-verdict')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('wis2-save')).toBeVisible();
  return token;
}

/** Open a step if it is closed. */
async function openStep(page: Page, n: number): Promise<void> {
  const toggle = page.getByTestId(`wis2-step-${n}-toggle`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Fill in a valid centre. */
async function fillCentre(page: Page): Promise<void> {
  await openStep(page, 1);
  await page.getByTestId('wis2-centre-name').fill('Trinidad and Tobago Met Service');
  await page.getByTestId('wis2-country').fill('Trinidad and Tobago');
  await page.getByTestId('wis2-centre-id').fill('tt-ttms');
  await page.getByTestId('wis2-contact-email').fill('wis2@example.org');
}

test.describe.configure({ timeout: 120_000 });

test.beforeEach(() => {
  test.skip(
    !betaAuthAvailable(),
    'Local test signing key is missing (.tmp/phase4-auth).',
  );
});

test.describe('Beta WIS2 setup page', () => {
  test('TC-BETA-WIS2-001 guest sees the lock panel and no setup data', async ({
    page,
  }) => {
    const answered: string[] = [];
    page.on('response', (response) => {
      if (response.url().includes('/api/v1/wis2-setup') && response.ok()) {
        answered.push(response.url());
      }
    });
    await seedBetaDisplay(page);
    await page.goto('/wis2-setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('wis2-locked')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('wis2-locked')).toContainText(
      'Sign in to set up WIS2',
    );
    await expect(
      page.getByTestId('wis2-locked').getByText('Needs sign-in', { exact: true }),
    ).toHaveCount(3);
    await expect(page.getByTestId('wis2-supplementary')).toHaveText(
      'WIS2 is a supplementary channel. It does not replace sending IWXXM over AMHS.',
    );
    // Opposite state: openSignedIn checks that both show for an operator.
    await expect(page.getByTestId('wis2-verdict')).toHaveCount(0);
    await expect(page.getByTestId('wis2-save')).toHaveCount(0);
    await page.getByTestId('wis2-sign-in').click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/wis2-setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('wis2-locked')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('wis2-register').click();
    await expect(page).toHaveURL(/\/register$/);
    expect(answered).toEqual([]);
  });

  test('TC-BETA-WIS2-002 steps open and close; centre checks; keyboard', async ({
    page,
  }) => {
    await openSignedIn(page);
    await expect(page.getByTestId('wis2-step-1-state')).toHaveText('To do');
    const s1 = page.getByTestId('wis2-step-1-toggle');
    const s2 = page.getByTestId('wis2-step-2-toggle');
    // Step 1 opens first for a new operator.
    await expect(s1).toHaveAttribute('aria-expanded', 'true');
    await s1.click();
    await expect(s1).toHaveAttribute('aria-expanded', 'false');
    await s2.click();
    await expect(s2).toHaveAttribute('aria-expanded', 'true');
    await expect(s1).toHaveAttribute('aria-expanded', 'false');

    // Keyboard: focus step 1 and press Enter.
    await s1.focus();
    await page.keyboard.press('Enter');
    await expect(s1).toHaveAttribute('aria-expanded', 'true');
    await expect(s2).toHaveAttribute('aria-expanded', 'false');

    // Bad centre-id: inline error after leaving the field.
    const centreId = page.getByTestId('wis2-centre-id');
    await centreId.fill('My Centre');
    await centreId.blur();
    await expect(page.getByTestId('wis2-centre-id-error')).toHaveText(
      'Use lower case letters, numbers and hyphens only, with no space.',
    );
    await expect(centreId).toHaveAttribute('aria-invalid', 'true');
    await centreId.fill('tt-ttms');
    // Opposite state: the error shows above, for the value My Centre.
    await expect(page.getByTestId('wis2-centre-id-error')).toHaveCount(0);

    // Bad contact email.
    const email = page.getByTestId('wis2-contact-email');
    await email.fill('not an email');
    await email.blur();
    await expect(page.getByTestId('wis2-contact-email-error')).toHaveText(
      'Enter an email address such as name@example.org.',
    );
    await email.fill('wis2@example.org');
    // Opposite state: the error shows above, for the bad email.
    await expect(page.getByTestId('wis2-contact-email-error')).toHaveCount(0);
  });

  test('TC-BETA-WIS2-003 step 2: credentials are not collected', async ({ page }) => {
    // The sign-in page does have a password field, so the locator works.
    const passwordField = page.locator('input[type="password"]');
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(passwordField).toBeVisible({ timeout: 30_000 });

    await openSignedIn(page);
    await openStep(page, 2);
    await expect(page.getByTestId('wis2-credentials-note')).toContainText(
      'Sign-in details are not collected yet.',
    );
    await expect(page.getByTestId('wis2-not-connected-tag')).toHaveText(
      'Not connected yet',
    );
    await expect(page.getByTestId('wis2-test-connection')).toBeDisabled();
    await expect(page.getByTestId('wis2-connection-status')).toHaveText(
      'Not tested yet',
    );
    // Opposite state: the same locator found the field on the sign-in page above.
    await expect(passwordField).toHaveCount(0);
  });

  test('TC-BETA-WIS2-004 save, topics from the API, core warning, reload keeps values', async ({
    page,
    request,
  }) => {
    const token = await openSignedIn(page);
    await fillCentre(page);

    // Step 3: products, format, stations.
    await openStep(page, 3);
    await expect(page.getByTestId('wis2-topics-empty')).toBeVisible();
    await page.getByTestId('wis2-product-metar-speci').check();
    await page.getByTestId('wis2-product-taf').check();
    await page.getByTestId('wis2-product-sigmet').check();
    await page.getByTestId('wis2-format').selectOption('iwxxm');
    await page.getByTestId('wis2-stations').selectOption('choose');
    const list = page.getByTestId('wis2-station-list');
    await list.fill('TTPP, XX1');
    await list.blur();
    await expect(page.getByTestId('wis2-station-list-error')).toHaveText(
      'Not an ICAO code: XX1.',
    );
    // Save with an error: the step opens and the field gets focus.
    await page.getByTestId('wis2-step-3-toggle').click();
    await page.getByTestId('wis2-save').click();
    await expect(page.getByTestId('wis2-step-3-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(list).toBeFocused();
    await list.fill('TTPP TBPB');
    // Opposite state: the error shows above, for the code XX1.
    await expect(page.getByTestId('wis2-station-list-error')).toHaveCount(0);

    // Step 4: core shows the warning.
    await openStep(page, 4);
    await page.getByTestId('wis2-catalogue-title').fill('TTMS aviation reports');
    await page.getByTestId('wis2-data-policy').selectOption('core');
    await expect(page.getByTestId('wis2-core-warning')).toHaveText(
      /Aviation data on WIS2 should be recommended, not core\./,
    );
    await page.getByTestId('wis2-data-policy').selectOption('recommended');
    // Opposite state: the warning shows above, while the policy is core.
    await expect(page.getByTestId('wis2-core-warning')).toHaveCount(0);
    await page
      .getByTestId('wis2-catalogue-description')
      .fill('METAR and TAF from Trinidad and Tobago.');

    await expect(page.getByTestId('wis2-save-status')).toHaveText('Not saved yet');
    await page.getByTestId('wis2-save').click();
    await expect(page.getByTestId('wis2-save-status')).toHaveText(
      /^Saved\. Last saved \d{2}:\d{2} UTC$/,
      { timeout: 30_000 },
    );
    await expect(page.getByTestId('wis2-save')).toBeDisabled();

    // Topics come from the API after the save.
    await openStep(page, 3);
    const topics = page.getByTestId('wis2-topics').locator('li');
    await expect(topics).toHaveText([
      'origin/a/wis2/tt-ttms/data/recommended/weather/aviation/metar',
      'origin/a/wis2/tt-ttms/data/recommended/weather/aviation/taf',
    ]);
    for (const topic of await topics.allTextContents()) {
      expect(topic).not.toContain('/data/core/');
    }
    await expect(page.getByTestId('wis2-topic-missing-sigmet')).toContainText(
      'has no WIS2 aviation topic yet',
    );

    const saved = await wis2Api(request, 'GET', { token });
    const body = (await saved.json()) as {
      centre_id: string;
      publish: { products: string[]; format: string; stations: string[] | 'all' };
      catalogue: { data_policy: string };
      credentials_collected: boolean;
    };
    expect(body.centre_id).toBe('tt-ttms');
    expect(body.publish.format).toBe('iwxxm');
    expect(body.publish.stations).toEqual(['TTPP', 'TBPB']);
    expect(body.catalogue.data_policy).toBe('recommended');
    expect(body.credentials_collected).toBe(false);

    // Reload keeps the values.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('wis2-save-status')).toHaveText(
      /^Last saved \d{2}:\d{2} UTC$/,
      { timeout: 30_000 },
    );
    await expect(page.getByTestId('wis2-step-1-state')).toHaveText(/Done/);
    await openStep(page, 1);
    await expect(page.getByTestId('wis2-centre-id')).toHaveValue('tt-ttms');
    await expect(page.getByTestId('wis2-contact-email')).toHaveValue(
      'wis2@example.org',
    );
    await openStep(page, 3);
    await expect(page.getByTestId('wis2-product-taf')).toBeChecked();
    await expect(page.getByTestId('wis2-format')).toHaveValue('iwxxm');
    await expect(page.getByTestId('wis2-station-list')).toHaveValue('TTPP TBPB');
    await openStep(page, 4);
    await expect(page.getByTestId('wis2-catalogue-title')).toHaveValue(
      'TTMS aviation reports',
    );
  });

  test('TC-BETA-WIS2-005 leave-site dialog: Stay here, then Continue opens wmo.int', async ({
    page,
    context,
  }) => {
    await openSignedIn(page);
    const open = page.getByTestId('wis2-open-website');
    await open.click();
    const dialog = page.getByTestId('wis2-leave-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    await expect(dialog).toContainText('Open the WIS2 website?');
    await page.getByTestId('wis2-leave-stay').click();
    // Opposite state: the dialog is visible above, before Stay here.
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/wis2-setup$/);

    // Do not load the external site: answer it locally.
    await context.route('https://wmo.int/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>stub</p>' }),
    );
    await open.click();
    await expect(dialog).toBeVisible();
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      page.getByTestId('wis2-leave-continue').click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    expect(new URL(popup.url()).hostname).toBe('wmo.int');
    expect(popup.url()).toBe('https://wmo.int/activities/wmo-information-system-wis');
    await popup.close();
    // Opposite state: the dialog is visible above, before Continue.
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/wis2-setup$/);
  });

  test('TC-BETA-WIS2-006 API refuses a PATCH that carries a password (422)', async ({
    request,
  }) => {
    const token = mintBetaToken(randomUUID());
    for (const data of [
      { centre_name: 'X', password: 'secret' },
      { username: 'u' },
      { token: 't' },
      { credentials: { user: 'u' } },
    ]) {
      const response = await wis2Api(request, 'PATCH', { token, data });
      expect(response.status(), JSON.stringify(data)).toBe(422);
    }
    const after = await wis2Api(request, 'GET', { token });
    expect(after.status()).toBe(200);
    expect(((await after.json()) as { centre_name: string }).centre_name).toBe('');
  });

  test('TC-BETA-WIS2-007 API refuses a guest (401)', async ({ request }) => {
    expect(
      (await wis2Api(request, 'PATCH', { data: { centre_name: 'X' } })).status(),
    ).toBe(401);
    expect((await wis2Api(request, 'GET')).status()).toBe(401);
    expect((await wis2Api(request, 'DELETE')).status()).toBe(401);
  });

  test('TC-BETA-WIS2-008 one operator cannot read another operator setup', async ({
    request,
  }) => {
    const tokenA = mintBetaToken(randomUUID());
    const saved = await wis2Api(request, 'PATCH', {
      token: tokenA,
      data: { centre_name: 'Only A', centre_id: 'tt-a' },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const tokenB = mintBetaToken(randomUUID());
    const other = await wis2Api(request, 'GET', { token: tokenB });
    expect(((await other.json()) as { centre_name: string }).centre_name).toBe('');
  });
});
