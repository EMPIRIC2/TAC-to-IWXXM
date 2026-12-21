/**
 * Beta Dissemination page (`/dissemination`) in a real browser against the
 * local API and Postgres: saved records and previews.
 *
 * Proves that a signed-in operator can save, reopen and delete a draft and
 * keep an address book; that the sent log is empty and nothing is ever sent;
 * that the dev review previews open; and that one operator cannot see
 * another operator's draft or contact.
 *
 * [Corpus: dissemination-posture] [Corpus: fr FR-090..FR-097] [Corpus: api]
 * [Corpus: tests TC-BETA-DISSEM-007..012]
 */
import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import {
  METAR,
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
  signInBeta,
} from './playwright-beta-auth';

test.describe.configure({ timeout: 120_000 });

test.beforeEach(() => {
  test.skip(
    !betaAuthAvailable(),
    'Local test signing key is missing (.tmp/phase4-auth).',
  );
});

test.describe('Beta Dissemination page', () => {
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
    // Opposite state: the alert is visible above, before Cancel.
    await expect(alert).toHaveCount(0);
    await expect(page.getByTestId(`dissem-draft-${draft.id}`)).toBeVisible();
    await page.getByTestId(`dissem-draft-${draft.id}-delete`).click();
    await page.getByTestId('dissem-draft-delete-confirm').click();
    // Opposite state: the draft row is visible above, after Cancel.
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
    // Opposite state: the contact row shows above, before Delete.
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
    // Opposite state: the dialog is visible above, before Escape.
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
    context,
    request,
  }) => {
    const subA = randomUUID();
    const tokenA = mintBetaToken(subA);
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

    // A's own page shows the contact.
    const pageA = await context.newPage();
    await seedBetaDisplay(pageA);
    await signInBeta(pageA, subA);
    await pageA.goto('/dissemination', { waitUntil: 'domcontentloaded' });
    await expect(pageA.getByTestId(`dissem-contact-${contactId}-name`)).toHaveText(
      'A only',
      { timeout: 30_000 },
    );
    await pageA.close();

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
    // Opposite state: A's own page shows this contact name above.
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
