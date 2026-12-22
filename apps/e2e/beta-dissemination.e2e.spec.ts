/**
 * Beta Dissemination page (`/dissemination`) in a real browser against the
 * local API and Postgres: the three steps.
 *
 * Proves that a guest sees the lock panel and no per-user data; that a
 * signed-in operator can choose reports, build the bulletin heading from the
 * API, set station defaults, override and reset heading parts, and see the
 * WIS2 and EDIS channel rules; and that nothing is ever sent (no request to
 * a send or publish path). Drafts, contacts, the sent log, previews and
 * operator isolation are in `beta-dissemination-records.e2e.spec.ts`.
 *
 * WIS2 is a supplementary channel; aviation topics are recommended data.
 * EDIS takes TAC only. [Corpus: dissemination-posture]
 * [Corpus: fr FR-090..FR-097] [Corpus: api] [Corpus: tests TC-BETA-DISSEM-001..006]
 */
import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import {
  METAR,
  METAR_ID_PART,
  betaApi,
  openSignedIn,
  setTtppDefaults,
  toStep2,
  watchSends,
} from './beta-dissemination-helpers';
import {
  betaAuthAvailable,
  mintBetaToken,
  seedBetaDisplay,
} from './playwright-beta-auth';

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
    // Opposite state: openSignedIn checks that the steps show for an operator.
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
    // Opposite state: the error shows above, while no report is chosen.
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
    // Opposite state: the a1a2 error shows below after focus leaves the field;
    // TC-BETA-DISSEM-004 shows the ii error for the value 3A.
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
    // Opposite state: the same mark showed once above, after the area override.
    await expect(marked).toHaveCount(0);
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
    // Opposite state: the topic list shows below, once the centre-id is saved.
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
    // Opposite state: TC-BETA-DISSEM-010 shows this dialog in the dev preview.
    await expect(page.getByTestId('dissem-confirm')).toHaveCount(0);

    // EDIS takes TAC only.
    await page.getByTestId('dissem-channel-edis').click();
    // Opposite state: the blocked note shows below, once the format is IWXXM.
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
    // Opposite state: TC-BETA-DISSEM-007 shows this status after a real save.
    await expect(page.getByTestId('dissem-draft-status')).toHaveCount(0);
    expect(draftPosts).toBe(0);
    await expect(page.getByTestId('dissem-send')).toHaveText('Send via EDIS');
    await expect(page.getByTestId('dissem-send')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.getByTestId('dissem-send').click({ force: true });
    // Opposite state: TC-BETA-DISSEM-010 shows this dialog in the dev preview.
    await expect(page.getByTestId('dissem-confirm')).toHaveCount(0);

    await expect(page.getByTestId('dissem-log-summary')).toHaveText(
      'Nothing sent today.',
    );
    expect(sends).toEqual([]);
  });
});
