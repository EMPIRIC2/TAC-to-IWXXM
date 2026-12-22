/**
 * Regression tests for the adversarial and e2e findings on the
 * Dissemination page (H1, H4, M2, M3, M4, L1, L13 and the new API errors).
 * Each test name starts with the finding id.
 * [Corpus: tests] [Corpus: ui-style §Dialogs] [Corpus: api]
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/disseminationApi';
import {
  CONTACTS,
  DRAFT,
  DRAFT_SUMMARY,
  HEADING,
  TOPICS,
  setupDissemMocks,
} from '@/test/dissemFixtures';
import { DisseminationPage } from './DisseminationPage';

vi.mock('@/utils/disseminationApi');

/**
 * Render the signed-in page and wait for the steps.
 *
 * @returns User event and navigate mock
 */
async function renderReady() {
  const user = userEvent.setup();
  const onNavigate = vi.fn();
  render(<DisseminationPage onNavigate={onNavigate} accessToken="tok" />);
  await screen.findByTestId('dissem-steps');
  return { user, onNavigate };
}

/**
 * Expect focus on `element`, then press Tab several times and expect focus
 * to stay inside `dialog`.
 *
 * @param user - User event
 * @param dialog - Alert element
 * @param element - Element that should have focus first
 */
async function expectFocusTrapped(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  element: HTMLElement,
) {
  await waitFor(() => expect(element).toHaveFocus());
  for (let i = 0; i < 4; i += 1) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
}

describe('Dissemination findings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
    window.history.replaceState(null, '', '/dissemination');
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('H1: the contact delete alert focuses Cancel and keeps Tab inside', async () => {
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    await user.click(screen.getByTestId('dissem-contact-c1-delete'));
    const dialog = screen.getByTestId('dissem-contact-delete');
    await expectFocusTrapped(
      user,
      dialog,
      within(dialog).getByTestId('dissem-contact-delete-cancel'),
    );
    await user.click(within(dialog).getByTestId('dissem-contact-delete-cancel'));
    expect(screen.queryByTestId('dissem-contact-delete')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('dissem-contact-c1-delete')).toHaveFocus(),
    );
  });

  it('H1: the draft delete alert focuses Cancel and keeps Tab inside', async () => {
    vi.mocked(api.listDrafts).mockResolvedValue([DRAFT_SUMMARY]);
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-drafts-toggle'));
    await user.click(screen.getByTestId('dissem-draft-d1-delete'));
    const dialog = screen.getByTestId('dissem-draft-delete');
    await expectFocusTrapped(
      user,
      dialog,
      within(dialog).getByTestId('dissem-draft-delete-cancel'),
    );
  });

  it('H1: the send confirm dialog focuses Cancel and keeps Tab inside', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    const dialog = await screen.findByTestId('dissem-confirm');
    await expectFocusTrapped(
      user,
      dialog,
      within(dialog).getByTestId('dissem-confirm-cancel'),
    );
  });

  it('H4: three clicks on contact Save in one tick send one request', async () => {
    let finish: (contact: api.Contact) => void = () => undefined;
    vi.mocked(api.createContact).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    await user.click(screen.getByTestId('dissem-add-contact'));
    await user.type(screen.getByTestId('dissem-c-name'), 'Desk');
    await user.type(screen.getByTestId('dissem-c-address'), 'desk@example.org');
    await user.click(screen.getByTestId('dissem-c-product-METAR'));
    const save = screen.getByTestId('dissem-c-save');
    act(() => {
      fireEvent.click(save);
      fireEvent.click(save);
      fireEvent.click(save);
    });
    expect(api.createContact).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ...CONTACTS[0]!, id: 'c9', name: 'Desk' }));
    expect(await screen.findByTestId('dissem-contact-saved')).toBeInTheDocument();
  });

  it('H4: three clicks on Save as draft in one tick send one request', async () => {
    let finish: (draft: api.Draft) => void = () => undefined;
    vi.mocked(api.saveDraft).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    const save = screen.getByTestId('dissem-save-draft');
    act(() => {
      fireEvent.click(save);
      fireEvent.click(save);
      fireEvent.click(save);
    });
    expect(api.saveDraft).toHaveBeenCalledTimes(1);
    await act(async () => finish(DRAFT));
    expect(await screen.findByTestId('dissem-draft-status')).toBeInTheDocument();
    await user.click(screen.getByTestId('dissem-save-draft'));
    await waitFor(() => expect(api.saveDraft).toHaveBeenCalledTimes(2));
  });

  it('M2: the draft sends the full WIS2 topic from WIS2 setup', async () => {
    vi.mocked(api.saveDraft).mockResolvedValue(DRAFT);
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    const topic = screen.getByTestId('dissem-topic') as HTMLSelectElement;
    expect(topic.value).toBe(TOPICS[0]);
    await user.selectOptions(topic, TOPICS[1]!);
    await user.click(screen.getByTestId('dissem-save-draft'));
    await waitFor(() =>
      expect(api.saveDraft).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({ channel: 'wis2', topic: TOPICS[1] }),
        null,
      ),
    );
  });

  it('M2: without a centre-id it sends topic null and links to WIS2 setup', async () => {
    vi.mocked(api.listWis2Topics).mockResolvedValue([]);
    vi.mocked(api.saveDraft).mockRejectedValue(
      new BetaApiError(
        422,
        'Value error, Use a WIS2 aviation topic for METAR or TAF from WIS2 setup.',
      ),
    );
    const { user, onNavigate } = await renderReady();
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    expect(screen.queryByTestId('dissem-topic')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-topic-hint')).toHaveTextContent(
      'Add your centre-id in WIS2 setup to choose a topic.',
    );
    await user.click(screen.getByTestId('dissem-save-draft'));
    expect(await screen.findByTestId('dissem-draft-error')).toHaveTextContent(
      /^Use a WIS2 aviation topic for METAR or TAF from WIS2 setup\.$/,
    );
    expect(api.saveDraft).toHaveBeenCalledWith(
      'tok',
      expect.objectContaining({ topic: null }),
      null,
    );
    await user.click(screen.getByTestId('dissem-topic-wis2-setup'));
    expect(onNavigate).toHaveBeenCalledWith('wis2');
  });

  it('M3: step 1 with no report and step 2 with missing fields are not Done', async () => {
    vi.mocked(api.listDissemSessions).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
    });
    vi.mocked(api.buildHeading).mockResolvedValue({
      ...HEADING,
      a1a2: null,
      missing: ['a1a2'],
    });
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    const tag1 = screen.getByTestId('dissem-step1-tag');
    expect(tag1).not.toHaveTextContent('✓');
    expect(tag1).toHaveTextContent('1 To do');
    expect(screen.getByTestId('dissem-step1')).toHaveTextContent(
      'Choose at least one report.',
    );
    const tag2 = screen.getByTestId('dissem-step2-tag');
    expect(tag2).not.toHaveTextContent('✓');
    expect(tag2).toHaveTextContent('2 To do');
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent(
      'Fill in the missing parts.',
    );
  });

  it('M4: a History call that times out shows the error and Try again', async () => {
    vi.mocked(api.listDissemSessions)
      .mockRejectedValueOnce(new BetaApiError(0, 'The service did not answer.'))
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, limit: 50 });
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-error-text')).toHaveTextContent(
      'Could not load',
    );
    expect(api.listDissemSessions).toHaveBeenCalledWith('tok', expect.any(AbortSignal));
    await user.click(screen.getByTestId('dissem-retry'));
    expect(await screen.findByTestId('dissem-steps')).toBeInTheDocument();
  });

  it('M4: a 401 from History says the session has ended', async () => {
    vi.mocked(api.listDissemSessions).mockRejectedValue(
      new BetaApiError(401, 'Not signed in.'),
    );
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-error-text')).toHaveTextContent(
      'Your session has ended. Sign in again.',
    );
  });

  it('L1: after a delete, focus goes to the next Edit, then to Add contact', async () => {
    vi.mocked(api.listContacts).mockResolvedValue([CONTACTS[0]!, CONTACTS[1]!]);
    vi.mocked(api.deleteContact).mockResolvedValue(undefined);
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    await user.click(screen.getByTestId('dissem-contact-c1-delete'));
    await user.click(screen.getByTestId('dissem-contact-delete-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('dissem-contact-c2-edit')).toHaveFocus(),
    );
    await user.click(screen.getByTestId('dissem-contact-c2-delete'));
    await user.click(screen.getByTestId('dissem-contact-delete-confirm'));
    await waitFor(() => expect(screen.getByTestId('dissem-add-contact')).toHaveFocus());
  });

  it('L1: deleting the last row focuses the row before it', async () => {
    vi.mocked(api.listContacts).mockResolvedValue([CONTACTS[0]!, CONTACTS[1]!]);
    vi.mocked(api.deleteContact).mockResolvedValue(undefined);
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    await user.click(screen.getByTestId('dissem-contact-c2-delete'));
    await user.click(screen.getByTestId('dissem-contact-delete-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('dissem-contact-c1-edit')).toHaveFocus(),
    );
  });

  it('L13: user text sits in bdi so a U+202E cannot flip the text after it', async () => {
    const name = 'Desk \u202Eevil';
    vi.mocked(api.listContacts).mockResolvedValue([
      { ...CONTACTS[0]!, name, address: 'a\u202E@example.org' },
    ]);
    vi.mocked(api.listDrafts).mockResolvedValue([
      { ...DRAFT_SUMMARY, title: 'T\u202Eitle' },
    ]);
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    const cell = screen.getByTestId('dissem-contact-c1-name');
    expect(cell.tagName).toBe('BDI');
    expect(cell).toHaveTextContent(name);
    const row = screen.getByTestId('dissem-contact-c1');
    expect(row.querySelectorAll('bdi').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByTestId('dissem-draft-d1-title').tagName).toBe('BDI');
    await user.click(screen.getByTestId('dissem-contact-c1-delete'));
    expect(screen.getByTestId('dissem-contact-delete-name').tagName).toBe('BDI');
  });

  it('L13: the confirm dialog shows the recipient in bdi', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    const to = await screen.findByTestId('dissem-confirm-to');
    expect(to.tagName).toBe('BDI');
  });

  it.each([
    [
      422,
      'Value error, Remove the user name and password from the WIS2 link.',
      'Remove the user name and password from the WIS2 link.',
    ],
    [
      422,
      'Value error, The name has hidden or direction characters.',
      'The name has hidden or direction characters.',
    ],
    [
      409,
      'You can keep up to 200 contacts. Delete one to add another.',
      'You can keep up to 200 contacts. Delete one to add another.',
    ],
  ])(
    'API errors: a %i contact error shows in words next to the form',
    async (status, detail, shown) => {
      vi.mocked(api.createContact).mockRejectedValue(new BetaApiError(status, detail));
      const { user } = await renderReady();
      await user.click(screen.getByTestId('dissem-book-toggle'));
      await user.click(screen.getByTestId('dissem-add-contact'));
      await user.type(screen.getByTestId('dissem-c-name'), 'Desk');
      await user.selectOptions(screen.getByTestId('dissem-c-channel'), 'wis2');
      await user.type(
        screen.getByTestId('dissem-c-address'),
        'https://node.example.org',
      );
      await user.click(screen.getByTestId('dissem-c-product-METAR'));
      await user.click(screen.getByTestId('dissem-c-save'));
      const form = screen.getByTestId('dissem-contact-form');
      expect(await within(form).findByTestId('dissem-contact-error')).toHaveTextContent(
        new RegExp(`^${shown.replace(/[.]/g, '\\.')}$`),
      );
    },
  );

  it('8: the sent preview never shows the recipient placeholder', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=sent');
    vi.mocked(api.listContacts).mockResolvedValue([]);
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    const banner = await screen.findByTestId('dissem-sent');
    expect(banner).toHaveTextContent('EDIS to RTH Washington · accepted');
    expect(banner).not.toHaveTextContent('Choose a recipient');
    const table = screen.getByTestId('dissem-log-table');
    expect(table).toHaveTextContent('RTH Washington');
    expect(table).not.toHaveTextContent('Choose a recipient');
    expect(screen.getByTestId('dissem-log-note')).toHaveTextContent(
      /^A sent bulletin cannot be recalled\. To fix one, send a correction\.$/,
    );
  });

  it('9: with no report the confirm dialog and step 1 say No report chosen', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    vi.mocked(api.listDissemSessions).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
    });
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    const report = await screen.findByTestId('dissem-confirm-report');
    expect(report).toHaveTextContent(/^No report chosen$/);
    expect(report).not.toHaveTextContent('Passed');
    expect(screen.getByTestId('dissem-step1')).not.toHaveTextContent('0 ·');
  });

  it('9: with a report the confirm dialog reads 1 METAR · TAC · ✓ Passed', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-confirm-report')).toHaveTextContent(
      /^1 METAR · TAC · ✓ Passed$/,
    );
  });

  it('10: step 2 shows no field error until the field is edited or left', async () => {
    vi.mocked(api.buildHeading).mockResolvedValue({
      ...HEADING,
      a1a2: null,
      missing: ['a1a2'],
    });
    const { user } = await renderReady();
    await user.click(screen.getByTestId('dissem-next-2'));
    await waitFor(() =>
      expect(screen.getByTestId('dissem-heading-tac')).toHaveTextContent('SA--'),
    );
    expect(screen.queryByTestId('dissem-h-a1a2-err')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-h-a1a2')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByTestId('dissem-h-t1t2-tag')).toHaveTextContent('Auto');
    await user.type(screen.getByTestId('dissem-h-a1a2'), 'T');
    await user.clear(screen.getByTestId('dissem-h-a1a2'));
    expect(screen.getByTestId('dissem-h-a1a2')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('dissem-h-a1a2-err')).toHaveTextContent(
      'Fill in this field.',
    );
  });
});
