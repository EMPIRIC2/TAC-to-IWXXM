/**
 * Beta Dissemination page (`/dissemination`) in a real browser against the
 * local API and Postgres.
 *
 * Proves that a guest sees the lock panel and no per-user data; that a
 * signed-in operator can choose reports, build the bulletin heading from the
 * API, set station defaults, override and reset heading parts, see the WIS2
 * and EDIS channel rules, save, reopen and delete a draft, and keep an
 * address book; that nothing is ever sent (no request to a send or publish
 * path); that the dev review previews open; and that one operator cannot
 * see another operator's draft or contact.
 *
 * WIS2 is a supplementary channel; aviation topics are recommended data.
 * EDIS takes TAC only. [Corpus: dissemination-posture]
 * [Corpus: fr FR-090..FR-097] [Corpus: api] [Corpus: tests TC-BETA-DISSEM-001..012]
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

const METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';
const TAF = 'TAF TTPP 111700Z 1118/1218 09010KT 9999 FEW025 TX32/1118Z TN24/1210Z=';
const METAR_ID_PART = ':0';

/**
 * Call the local API as one operator. The local API restarts when its
 * source changes, so a call gets a longer wait and one retry.
 */
async function betaApi(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  apiPath: string,
  options: { token?: string; data?: unknown } = {},
) {
  const call = () =>
    request.fetch(`${BETA_API}/api/v1${apiPath}`, {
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

/** Origin of the app under test (its own module files are not sends). */
const APP_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:18140')
  .origin;

/**
 * Watch every request that leaves the page for an API or another host;
 * collect the ones whose path names a send or a publish. The dev server's
 * own source modules (such as `DissemStepSend.tsx`) are not counted.
 */
function watchSends(page: Page): string[] {
  const hits: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.toLowerCase();
    const ownModule = url.origin === APP_ORIGIN && !path.startsWith('/api/');
    if (!ownModule && (path.includes('send') || path.includes('publish'))) {
      hits.push(`${request.method()} ${request.url()}`);
    }
  });
  return hits;
}

/** Save one finished work session with the METAR and the TAF converted. */
async function seedReports(request: APIRequestContext, token: string): Promise<string> {
  const response = await betaApi(request, 'POST', '/work-sessions', {
    token,
    data: {
      product: 'METAR',
      title: 'Dissemination e2e',
      manual_tac: `${METAR}\n${TAF}`,
      status: 'finished',
      converted_results: [
        { tac_input: METAR, iwxxm_xml: '<iwxxm:METAR/>', ok: true },
        { tac_input: TAF, iwxxm_xml: '<iwxxm:TAF/>', ok: true },
      ],
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const body = (await response.json()) as { id: string };
  return body.id;
}

/** Open the page signed in, with reports in History. */
async function openSignedIn(
  page: Page,
  request: APIRequestContext,
  search = '',
): Promise<{ token: string; sessionId: string; sub: string }> {
  const sub = randomUUID();
  await seedBetaDisplay(page);
  const token = await signInBeta(page, sub);
  const sessionId = await seedReports(request, token);
  await page.goto(`/dissemination${search}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('dissem-page')).toBeVisible({ timeout: 30_000 });
  return { token, sessionId, sub };
}

/** Choose the METAR only and go to step 2. */
async function toStep2(page: Page, sessionId: string): Promise<void> {
  const metar = page.getByTestId(`dissem-pick-${sessionId}${METAR_ID_PART}-check`);
  await expect(metar).toBeVisible({ timeout: 30_000 });
  await expect(metar).toBeChecked();
  await page.getByTestId('dissem-format-tac').check();
  await page.getByTestId('dissem-next-2').click();
  await expect(page.getByTestId('dissem-step2-toggle')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByTestId('dissem-heading-loading')).toHaveCount(0, {
    timeout: 15_000,
  });
}

/** Save station defaults for TTPP in the inline table. */
async function setTtppDefaults(page: Page): Promise<void> {
  await page.getByTestId('dissem-defaults-toggle').click();
  await page.getByTestId('dissem-def-TTPP-edit').click();
  await page.getByTestId('dissem-def-TTPP-metar').fill('SATD31');
  await page.getByTestId('dissem-def-TTPP-taf').fill('FTTD31');
  await page.getByTestId('dissem-def-TTPP-cccc').fill('TTPP');
  await page.getByTestId('dissem-def-TTPP-save').click();
  await expect(page.getByTestId('dissem-defaults-status')).toHaveText(
    'Station defaults saved.',
  );
  await expect(page.getByTestId('dissem-def-TTPP')).toContainText('SATD31');
}

test.describe.configure({ timeout: 120_000 });

test.beforeEach(() => {
  test.skip(
    !betaAuthAvailable(),
    'Local test signing key is missing (.tmp/phase4-auth).',
  );
});

test.describe('Beta Dissemination page', () => {
  test('TC-BETA-DISSEM-001 guest sees the lock panel and no operator data', async ({
    page,
  }) => {
    const answered: string[] = [];
    page.on('response', (response) => {
      const url = response.url();
      if (/\/api\/v1\/(dissemination|work-sessions)/.test(url) && response.ok()) {
        answered.push(url);
      }
    });
    await seedBetaDisplay(page);
    await page.goto('/dissemination', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dissem-locked')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('dissem-locked')).toContainText(
      'Sign in to send reports',
    );
    for (const n of [1, 2, 3]) {
      await expect(page.getByTestId(`dissem-locked-step${n}`)).toContainText(
        'Needs sign-in',
      );
    }
    await expect(page.getByText('Needs sign-in', { exact: true })).toHaveCount(3);
    await expect(page.getByTestId('dissem-without-sign-in')).toBeVisible();
    await expect(page.getByTestId('dissem-steps')).toHaveCount(0);
    expect(answered).toEqual([]);

    await page.getByTestId('dissem-sign-in').click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/dissemination', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dissem-locked')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('dissem-create-account').click();
    await expect(page).toHaveURL(/\/register$/);
    expect(answered).toEqual([]);
  });

  test('TC-BETA-DISSEM-002 guest API calls are refused', async ({ request }) => {
    for (const path of [
      '/dissemination/status',
      '/dissemination/drafts',
      '/dissemination/contacts',
      '/dissemination/station-defaults',
    ]) {
      const response = await betaApi(request, 'GET', path);
      expect(response.status(), path).toBe(401);
    }
  });

  test('TC-BETA-DISSEM-003 step 1 and step 2: heading from the API with Auto tags', async ({
    page,
    request,
  }) => {
    const sends = watchSends(page);
    const { sessionId } = await openSignedIn(page, request);
    await expect(page.getByTestId('dissem-step1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(page.getByTestId(`dissem-pick-${sessionId}:1`)).toContainText('TAF');
    // No report chosen: Next shows the inline error.
    await page.getByTestId(`dissem-pick-${sessionId}${METAR_ID_PART}-check`).uncheck();
    await page.getByTestId('dissem-next-2').click();
    await expect(page.getByTestId('dissem-pick-error')).toHaveText(
      'Choose at least one report.',
    );
    await page.getByTestId(`dissem-pick-${sessionId}${METAR_ID_PART}-check`).check();
    await expect(page.getByTestId('dissem-pick-error')).toHaveCount(0);
    await toStep2(page, sessionId);

    await expect(page.getByTestId('dissem-h-t1t2')).toHaveValue('SA');
    await expect(page.getByTestId('dissem-h-cccc')).toHaveValue('TTPP');
    await expect(page.getByTestId('dissem-h-yygggg')).toHaveValue('111800');
    for (const field of ['t1t2', 'cccc', 'yygggg']) {
      await expect(page.getByTestId(`dissem-h-${field}-tag`)).toHaveText('Auto');
    }
    await expect(page.getByTestId('dissem-h-bbb-tag')).toHaveText('Optional');
    // No station default yet: area and number are missing.
    await expect(page.getByTestId('dissem-h-a1a2')).toHaveValue('');
    // No red error on first open; it shows once the operator leaves the field.
    await expect(page.getByTestId('dissem-h-a1a2-err')).toHaveCount(0);
    await expect(page.getByTestId('dissem-h-ii-err')).toHaveCount(0);
    await page.getByTestId('dissem-h-a1a2').focus();
    await page.getByTestId('dissem-h-ii').focus();
    await expect(page.getByTestId('dissem-h-a1a2-err')).toHaveText(
      'Fill in this field.',
    );
    await expect(page.getByTestId('dissem-h-ii-err')).toHaveCount(0);
    await expect(page.getByTestId('dissem-heading-tac')).toHaveText(
      'SA---- TTPP 111800',
    );
    await expect(page.getByTestId('dissem-step2-toggle')).toContainText(
      'Fill in the missing parts.',
    );
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-004 station defaults complete the heading; override, errors, reset', async ({
    page,
    request,
  }) => {
    const sends = watchSends(page);
    const { sessionId } = await openSignedIn(page, request);
    await toStep2(page, sessionId);
    await setTtppDefaults(page);

    await expect(page.getByTestId('dissem-h-a1a2')).toHaveValue('TD', {
      timeout: 10_000,
    });
    await expect(page.getByTestId('dissem-h-ii')).toHaveValue('31');
    await expect(page.getByTestId('dissem-h-a1a2-tag')).toHaveText('Auto');
    await expect(page.getByTestId('dissem-heading-tac')).toHaveText(
      'SATD31 TTPP 111800',
    );
    await expect(page.getByTestId('dissem-heading-iwxxm')).toHaveText(
      'LATD31 TTPP 111800',
    );
    await expect(page.getByTestId('dissem-step2-toggle')).toContainText(
      'SATD31 TTPP 111800',
    );

    // Override the area.
    await page.getByTestId('dissem-h-a1a2').fill('TT');
    await expect(page.getByTestId('dissem-h-a1a2-tag')).toHaveText('Overridden');
    await expect(page.getByTestId('dissem-heading-tac')).toHaveText(
      'SATT31 TTPP 111800',
    );
    const marked = page.getByTestId('dissem-heading-tac').locator('[data-over="true"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText('TT');
    await expect(page.getByTestId('dissem-step2-toggle')).toContainText('1 override');

    // Lower case is upper-cased as typed.
    await page.getByTestId('dissem-h-a1a2').fill('tt');
    await expect(page.getByTestId('dissem-h-a1a2')).toHaveValue('TT');

    // Three letters in a two-letter field: the API check returns an error.
    await page.getByTestId('dissem-h-a1a2').fill('TTT');
    await expect(page.getByTestId('dissem-h-a1a2-err')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId('dissem-h-a1a2')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    // A BBB value that is not allowed.
    await page.getByTestId('dissem-h-a1a2').fill('TD');
    await expect(page.getByTestId('dissem-h-a1a2-err')).toHaveCount(0, {
      timeout: 10_000,
    });
    await page.getByTestId('dissem-h-ii').fill('3A');
    await expect(page.getByTestId('dissem-h-ii-err')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('dissem-h-ii').fill('31');
    await expect(page.getByTestId('dissem-h-ii-err')).toHaveCount(0, {
      timeout: 10_000,
    });

    // Lower-case CCCC in the station defaults form is upper-cased; a
    // three-letter CCCC is refused inline.
    await page.getByTestId('dissem-def-TTPP-edit').click();
    await page.getByTestId('dissem-def-TTPP-cccc').fill('ttp');
    await expect(page.getByTestId('dissem-def-TTPP-cccc')).toHaveValue('TTP');
    await page.getByTestId('dissem-def-TTPP-metar').fill('xx');
    await page.getByTestId('dissem-def-TTPP-save').click();
    await expect(page.getByTestId('dissem-def-TTPP-cccc-err')).toHaveText(
      'Use four letters.',
    );
    await expect(page.getByTestId('dissem-def-TTPP-metar-err')).toContainText('SATD31');
    await page.getByTestId('dissem-def-TTPP-cancel').click();

    await page.getByTestId('dissem-reset').click();
    await expect(page.getByTestId('dissem-h-a1a2')).toHaveValue('TD');
    await expect(page.getByTestId('dissem-h-a1a2-tag')).toHaveText('Auto');
    await expect(
      page.getByTestId('dissem-heading-tac').locator('[data-over="true"]'),
    ).toHaveCount(0);
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-005 BBB "ZZZ" is refused by the heading check', async ({
    request,
  }) => {
    const sub = randomUUID();
    const token = mintBetaToken(sub);
    const response = await betaApi(request, 'POST', '/dissemination/heading/check', {
      token,
      data: {
        t1t2: 'SA',
        a1a2: 'TD',
        ii: '31',
        cccc: 'TTPP',
        yygggg: '111800',
        bbb: 'ZZZ',
      },
    });
    const body = (await response.json()) as {
      valid?: boolean;
      errors?: Record<string, string>;
    };
    // Field errors come back in the answer, not as 422.
    expect(response.status()).toBe(200);
    expect(body.valid).toBe(false);
    expect(body.errors?.bbb).toBeTruthy();
    // A draft that carries it is refused.
    const draft = await betaApi(request, 'POST', '/dissemination/drafts', {
      token,
      data: { heading: { bbb: 'ZZZ' } },
    });
    expect(draft.status()).toBe(422);
  });

  test('TC-BETA-DISSEM-006 step 3 WIS2 and EDIS rules; nothing is sent', async ({
    page,
    request,
  }) => {
    const sends = watchSends(page);
    const { sessionId, token } = await openSignedIn(page, request);
    await toStep2(page, sessionId);
    await page.getByTestId('dissem-next-3').click();
    await expect(page.getByTestId('dissem-step3-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await expect(page.getByTestId('dissem-channel-wis2')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByTestId('dissem-wis2-not-connected')).toHaveText(
      'Not connected yet',
    );
    // M2: no centre-id yet, so no topic to choose.
    await expect(page.getByTestId('dissem-topic')).toHaveCount(0);
    await expect(page.getByTestId('dissem-topic-hint')).toContainText(
      'Add your centre-id in WIS2 setup to choose a topic.',
    );
    const setup = await betaApi(request, 'PATCH', '/wis2-setup', {
      token,
      data: {
        centre_id: 'tt-e2e',
        publish: {
          products: ['metar_speci', 'taf'],
          format: 'iwxxm_tac',
          stations: 'all',
        },
      },
    });
    expect(setup.status(), await setup.text()).toBe(200);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await toStep2(page, sessionId);
    await page.getByTestId('dissem-next-3').click();
    await expect(page.getByTestId('dissem-topic')).toHaveValue(
      'origin/a/wis2/tt-e2e/data/recommended/weather/aviation/metar',
    );
    const options = await page
      .getByTestId('dissem-topic')
      .locator('option')
      .allTextContents();
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(option).toContain('/data/recommended/');
      expect(option).not.toContain('/data/core/');
    }
    await expect(page.getByTestId('dissem-route-note')).toHaveText(
      'WIS2 is a supplementary channel. Send IWXXM over AMHS to meet the ICAO exchange requirement.',
    );
    await expect(page.getByTestId('dissem-footer-note')).toHaveText(
      'Sending is not connected yet. You can save a draft.',
    );
    const send = page.getByTestId('dissem-send');
    await expect(send).toHaveText('Publish to CMO WIS2');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await send.click({ force: true });
    await expect(page.getByTestId('dissem-confirm')).toHaveCount(0);

    // EDIS takes TAC only.
    await page.getByTestId('dissem-channel-edis').click();
    await expect(page.getByTestId('dissem-edis-blocked')).toHaveCount(0);
    await expect(page.getByTestId('dissem-edis-text')).toContainText(METAR);
    await expect(page.getByTestId('dissem-edis-text')).not.toContainText('NNNN');
    await page.getByTestId('dissem-step1-toggle').click();
    await page.getByTestId('dissem-format-iwxxm').check();
    await page.getByTestId('dissem-step3-toggle').click();
    await expect(page.getByTestId('dissem-edis-blocked')).toHaveText(
      'EDIS takes TAC only. Send IWXXM over AMHS.',
    );
    const save = page.getByTestId('dissem-save-draft');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    let draftPosts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/dissemination/drafts')) {
        draftPosts += 1;
      }
    });
    await save.click({ force: true });
    await expect(page.getByTestId('dissem-draft-status')).toHaveCount(0);
    expect(draftPosts).toBe(0);
    await expect(page.getByTestId('dissem-send')).toHaveText('Send via EDIS');
    await expect(page.getByTestId('dissem-send')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.getByTestId('dissem-send').click({ force: true });
    await expect(page.getByTestId('dissem-confirm')).toHaveCount(0);

    await expect(page.getByTestId('dissem-log-summary')).toHaveText(
      'Nothing sent today.',
    );
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-007 save a draft, reopen it, delete it', async ({
    page,
    request,
  }) => {
    const sends = watchSends(page);
    const { sessionId, token } = await openSignedIn(page, request);
    await toStep2(page, sessionId);
    await setTtppDefaults(page);
    await expect(page.getByTestId('dissem-heading-tac')).toHaveText(
      'SATD31 TTPP 111800',
    );
    await page.getByTestId('dissem-h-bbb').selectOption('CCA');
    await expect(page.getByTestId('dissem-h-bbb-tag')).toHaveText('Overridden');
    await page.getByTestId('dissem-next-3').click();
    await page.getByTestId('dissem-channel-edis').click();
    await page.getByTestId('dissem-subject').fill('E2E subject');
    await page.getByTestId('dissem-save-draft').click();
    await expect(page.getByTestId('dissem-draft-status')).toHaveText('Draft saved.');

    const list = await betaApi(request, 'GET', '/dissemination/drafts', { token });
    expect(list.status()).toBe(200);
    const items = ((await list.json()) as { drafts: { id: string; title: string }[] })
      .drafts;
    expect(items).toHaveLength(1);
    const draft = items[0] as { id: string; title: string };
    expect(draft.title).toBe('SATD31 TTPP 111800 CCA');

    await expect(page.getByTestId('dissem-drafts-summary')).toHaveText('1 draft.');
    await page.getByTestId('dissem-drafts-toggle').click();
    await expect(page.getByTestId(`dissem-draft-${draft.id}`)).toContainText(
      'SATD31 TTPP 111800 CCA',
    );

    // Reload: the draft is still there and opens into the same steps.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dissem-drafts-summary')).toHaveText('1 draft.', {
      timeout: 30_000,
    });
    // A fresh page starts at step 1 with nothing changed.
    await expect(page.getByTestId('dissem-step1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await page.getByTestId('dissem-drafts-toggle').click();
    await page.getByTestId(`dissem-draft-${draft.id}-open`).click();
    await expect(page.getByTestId('dissem-drafts-status')).toHaveText('Draft opened.');
    await page.getByTestId('dissem-step2-toggle').click();
    await expect(page.getByTestId('dissem-h-bbb')).toHaveValue('CCA', {
      timeout: 10_000,
    });
    await expect(page.getByTestId('dissem-heading-tac')).toHaveText(
      'SATD31 TTPP 111800 CCA',
    );
    await page.getByTestId('dissem-step3-toggle').click();
    await expect(page.getByTestId('dissem-channel-edis')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByTestId('dissem-subject')).toHaveValue('E2E subject');

    // Delete with the confirm alert: Cancel keeps it, Delete removes it.
    await page.getByTestId(`dissem-draft-${draft.id}-delete`).click();
    const alert = page.getByTestId('dissem-draft-delete');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute('role', 'alertdialog');
    await expect(alert).toContainText('Delete this draft?');
    await page.getByTestId('dissem-draft-delete-cancel').click();
    await expect(alert).toHaveCount(0);
    await expect(page.getByTestId(`dissem-draft-${draft.id}`)).toBeVisible();
    await page.getByTestId(`dissem-draft-${draft.id}-delete`).click();
    await page.getByTestId('dissem-draft-delete-confirm').click();
    await expect(page.getByTestId(`dissem-draft-${draft.id}`)).toHaveCount(0);
    await expect(page.getByTestId('dissem-drafts-summary')).toHaveText(
      'No drafts yet.',
    );
    const gone = await betaApi(request, 'GET', `/dissemination/drafts/${draft.id}`, {
      token,
    });
    expect(gone.status()).toBe(404);
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-008 address book: add, validate, edit, delete', async ({
    page,
    request,
  }) => {
    const { token } = await openSignedIn(page, request);
    await page.getByTestId('dissem-book-toggle').click();
    await expect(page.getByTestId('dissem-book-summary')).toHaveText(
      'No contacts yet.',
    );
    await page.getByTestId('dissem-add-contact').click();
    const form = page.getByTestId('dissem-contact-form');
    await expect(form).toBeVisible();

    // Empty form.
    await page.getByTestId('dissem-c-save').click();
    await expect(page.getByTestId('dissem-c-name-err')).toHaveText('Enter a name.');
    await expect(page.getByTestId('dissem-c-address-err')).toHaveText(
      'Enter an address.',
    );
    await expect(page.getByTestId('dissem-c-products-err')).toHaveText(
      'Choose at least one product.',
    );

    // Bad email for EDIS.
    await page.getByTestId('dissem-c-name').fill('RTH Washington');
    await page.getByTestId('dissem-c-channel').selectOption('edis');
    await page.getByTestId('dissem-c-address').fill('not-an-email');
    await page.getByTestId('dissem-c-product-METAR').check();
    await page.getByTestId('dissem-c-save').click();
    await expect(page.getByTestId('dissem-c-address-err')).toHaveText(
      'Use an email address, such as ops@example.org.',
    );

    // javascript: link for WIS2.
    await page.getByTestId('dissem-c-channel').selectOption('wis2');
    await page.getByTestId('dissem-c-address').fill('javascript:alert(1)');
    await page.getByTestId('dissem-c-save').click();
    await expect(page.getByTestId('dissem-c-address-err')).toHaveText(
      'Use an https:// link with a host name.',
    );
    // The API refuses it too.
    const refused = await betaApi(request, 'POST', '/dissemination/contacts', {
      token,
      data: {
        name: 'Bad',
        channel: 'wis2',
        address: 'javascript:alert(1)',
        products: ['METAR'],
      },
    });
    expect(refused.status()).toBe(422);

    // Valid EDIS contact.
    await page.getByTestId('dissem-c-channel').selectOption('edis');
    await page.getByTestId('dissem-c-address').fill('edis@example.org');
    await page.getByTestId('dissem-c-save').click();
    await expect(page.getByTestId('dissem-contact-saved')).toHaveText('Contact saved.');
    await expect(page.getByTestId('dissem-book-summary')).toHaveText(
      '1 contact: 1 EDIS.',
    );
    const list = await betaApi(request, 'GET', '/dissemination/contacts', { token });
    const contacts = ((await list.json()) as { contacts: { id: string }[] }).contacts;
    expect(contacts).toHaveLength(1);
    const id = (contacts[0] as { id: string }).id;
    const row = page.getByTestId(`dissem-contact-${id}`);
    await expect(row).toContainText('RTH Washington');
    await expect(row).toContainText('edis@example.org');

    // Edit.
    await page.getByTestId(`dissem-contact-${id}-edit`).click();
    await expect(page.getByTestId('dissem-c-name')).toHaveValue('RTH Washington');
    await page.getByTestId('dissem-c-name').fill('RTH Washington EDIS');
    await page.getByTestId('dissem-c-save').click();
    await expect(row).toContainText('RTH Washington EDIS');

    // The new contact is offered in step 3 EDIS.
    await page.getByTestId('dissem-step3-toggle').click();
    await page.getByTestId('dissem-channel-edis').click();
    await expect(page.getByTestId('dissem-to').locator('option')).toContainText([
      'RTH Washington EDIS',
    ]);

    // Delete with the confirm alert.
    await page.getByTestId(`dissem-contact-${id}-delete`).click();
    await expect(page.getByTestId('dissem-contact-delete')).toContainText(
      'Delete this contact?',
    );
    await page.getByTestId('dissem-contact-delete-confirm').click();
    await expect(row).toHaveCount(0);
    await expect(page.getByTestId('dissem-book-summary')).toHaveText(
      'No contacts yet.',
    );
    const gone = await betaApi(request, 'GET', '/dissemination/contacts', { token });
    expect(((await gone.json()) as { contacts: unknown[] }).contacts).toHaveLength(0);
  });

  test('TC-BETA-DISSEM-009 sent log is empty', async ({ page, request }) => {
    const { token } = await openSignedIn(page, request);
    await expect(page.getByTestId('dissem-log-summary')).toHaveText(
      'Nothing sent today.',
    );
    const status = await betaApi(request, 'GET', '/dissemination/status', { token });
    const body = (await status.json()) as {
      sending_connected: boolean;
      sent_log: unknown[];
    };
    expect(body.sending_connected).toBe(false);
    expect(body.sent_log).toEqual([]);
  });

  test('TC-BETA-DISSEM-010 dev preview: confirm dialog closes on Escape', async ({
    page,
    request,
  }) => {
    const sends = watchSends(page);
    await openSignedIn(page, request, '?preview=confirm');
    const dialog = page.getByTestId('dissem-confirm');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    await expect(dialog).toContainText('Send this bulletin?');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-011 dev preview: sent banner', async ({ page, request }) => {
    const sends = watchSends(page);
    await openSignedIn(page, request, '?preview=sent');
    await expect(page.getByTestId('dissem-sent')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('dissem-sent')).toContainText('Sent at');
    await expect(page.getByTestId('dissem-send-another')).toBeVisible();
    expect(sends).toEqual([]);
  });

  test('TC-BETA-DISSEM-012 one operator cannot see another operator data', async ({
    page,
    request,
  }) => {
    const tokenA = mintBetaToken(randomUUID());
    const draft = await betaApi(request, 'POST', '/dissemination/drafts', {
      token: tokenA,
      data: {
        title: 'SATD31 TTPP 111800',
        reports: [{ product: 'METAR', tac: METAR }],
        format: 'tac',
        heading: {
          t1t2: 'SA',
          a1a2: 'TD',
          ii: '31',
          cccc: 'TTPP',
          yygggg: '111800',
          bbb: null,
        },
        overrides: [],
        channel: 'wis2',
        contact_id: null,
        topic: null,
        subject: null,
      },
    });
    expect(draft.status(), await draft.text()).toBe(201);
    const draftId = ((await draft.json()) as { id: string }).id;
    const contact = await betaApi(request, 'POST', '/dissemination/contacts', {
      token: tokenA,
      data: {
        name: 'A only',
        channel: 'edis',
        address: 'a@example.org',
        products: ['ALL'],
      },
    });
    expect(contact.status(), await contact.text()).toBe(201);
    const contactId = ((await contact.json()) as { id: string }).id;

    const subB = randomUUID();
    const tokenB = mintBetaToken(subB);
    expect(
      (
        await betaApi(request, 'GET', `/dissemination/drafts/${draftId}`, {
          token: tokenB,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await betaApi(request, 'PATCH', `/dissemination/contacts/${contactId}`, {
          token: tokenB,
          data: { name: 'Taken' },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await betaApi(request, 'DELETE', `/dissemination/contacts/${contactId}`, {
          token: tokenB,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await betaApi(request, 'DELETE', `/dissemination/drafts/${draftId}`, {
          token: tokenB,
        })
      ).status(),
    ).toBe(404);

    // B's page shows none of A's rows.
    await seedBetaDisplay(page);
    await signInBeta(page, subB);
    await page.goto('/dissemination', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dissem-drafts-summary')).toHaveText(
      'No drafts yet.',
      {
        timeout: 30_000,
      },
    );
    await expect(page.getByTestId('dissem-book-summary')).toHaveText(
      'No contacts yet.',
    );
    await expect(page.getByTestId('dissem-reports-empty')).toBeVisible();
    await expect(page.getByText('A only')).toHaveCount(0);

    // A still has both.
    expect(
      (
        await betaApi(request, 'GET', `/dissemination/drafts/${draftId}`, {
          token: tokenA,
        })
      ).status(),
    ).toBe(200);
  });
});
