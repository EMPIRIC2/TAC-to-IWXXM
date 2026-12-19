/**
 * Dissemination address book, drafts and sent log panels.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/disseminationApi';
import {
  CONTACTS,
  DRAFT,
  DRAFT_SUMMARY,
  METAR,
  setupDissemMocks,
} from '@/test/dissemFixtures';
import { DisseminationPage } from './DisseminationPage';

vi.mock('@/utils/disseminationApi');

/**
 * Render the page and open the address book.
 *
 * @returns User event
 */
async function openBook() {
  const user = userEvent.setup();
  render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
  await user.click(await screen.findByTestId('dissem-book-toggle'));
  return user;
}

describe('Dissemination address book', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
  });

  it('lists the contacts with a summary', async () => {
    await openBook();
    expect(screen.getByTestId('dissem-book-count')).toHaveTextContent('3');
    expect(screen.getByTestId('dissem-book-summary')).toHaveTextContent(
      '3 contacts: 1 EDIS, 1 WIS2, 1 email.',
    );
    const wis2 = screen.getByTestId('dissem-contact-c2');
    expect(wis2).toHaveTextContent('METAR, TAF');
    expect(wis2).toHaveTextContent('2026-12-17');
    expect(screen.getByTestId('dissem-contact-c3')).toHaveTextContent('All');
  });

  it('shows the empty book', async () => {
    vi.mocked(api.listContacts).mockResolvedValue([]);
    await openBook();
    expect(screen.getByTestId('dissem-book-summary')).toHaveTextContent(
      'No contacts yet.',
    );
  });

  it('checks and adds a contact, and shows a 409 limit', async () => {
    vi.mocked(api.createContact)
      .mockRejectedValueOnce(
        new BetaApiError(409, 'You can keep at most 200 contacts.'),
      )
      .mockResolvedValueOnce({
        ...CONTACTS[1]!,
        id: 'c4',
        name: 'Node two',
        address: 'https://two.example.org',
      });
    const user = await openBook();
    await user.click(screen.getByTestId('dissem-add-contact'));
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(screen.getByTestId('dissem-c-name-err')).toHaveTextContent('Enter a name.');
    expect(screen.getByTestId('dissem-c-address-err')).toHaveTextContent(
      'Enter an address.',
    );
    expect(screen.getByTestId('dissem-c-products-err')).toHaveTextContent(
      'Choose at least one product.',
    );
    await user.type(screen.getByTestId('dissem-c-name'), ' Node two ');
    await user.type(screen.getByTestId('dissem-c-address'), 'nope');
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(screen.getByTestId('dissem-c-address-err')).toHaveTextContent(
      'Use an email address',
    );
    await user.selectOptions(screen.getByTestId('dissem-c-channel'), 'wis2');
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(screen.getByTestId('dissem-c-address-err')).toHaveTextContent(
      'Use an https:// link',
    );
    await user.selectOptions(screen.getByTestId('dissem-c-channel'), 'amhs');
    await user.clear(screen.getByTestId('dissem-c-address'));
    await user.type(screen.getByTestId('dissem-c-address'), 'é');
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(screen.getByTestId('dissem-c-address-err')).toHaveTextContent(
      'printable ASCII',
    );
    await user.selectOptions(screen.getByTestId('dissem-c-channel'), 'wis2');
    await user.clear(screen.getByTestId('dissem-c-address'));
    await user.type(screen.getByTestId('dissem-c-address'), 'https://two.example.org');
    await user.click(screen.getByTestId('dissem-c-product-METAR'));
    await user.click(screen.getByTestId('dissem-c-product-ALL'));
    expect(screen.getByTestId('dissem-c-product-METAR')).not.toBeChecked();
    await user.click(screen.getByTestId('dissem-c-product-ALL'));
    await user.click(screen.getByTestId('dissem-c-product-TAF'));
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(await screen.findByTestId('dissem-contact-error')).toHaveTextContent(
      'at most 200 contacts',
    );
    await user.click(screen.getByTestId('dissem-c-save'));
    expect(await screen.findByTestId('dissem-contact-saved')).toHaveTextContent(
      'Contact saved.',
    );
    expect(api.createContact).toHaveBeenLastCalledWith('tok', {
      name: 'Node two',
      channel: 'wis2',
      address: 'https://two.example.org',
      products: ['TAF'],
    });
    expect(screen.getByTestId('dissem-contact-c4')).toBeInTheDocument();
  });

  it('edits a contact and cancels a form', async () => {
    vi.mocked(api.updateContact).mockResolvedValue({
      ...CONTACTS[2]!,
      name: 'CMO ops desk',
    });
    const user = await openBook();
    await user.click(screen.getByTestId('dissem-contact-c3-edit'));
    const name = screen.getByTestId('dissem-c-name');
    expect(name).toHaveValue('CMO operations');
    await user.clear(name);
    await user.type(name, 'CMO ops desk');
    await user.click(screen.getByTestId('dissem-c-save'));
    await waitFor(() =>
      expect(screen.getByTestId('dissem-contact-c3')).toHaveTextContent('CMO ops desk'),
    );
    expect(api.updateContact).toHaveBeenCalledWith('tok', 'c3', {
      name: 'CMO ops desk',
      channel: 'email',
      address: 'ops@example.org',
      products: ['ALL'],
    });
    await user.click(screen.getByTestId('dissem-add-contact'));
    await user.click(screen.getByTestId('dissem-c-cancel'));
    expect(screen.queryByTestId('dissem-contact-form')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('dissem-book-toggle'));
    expect(screen.getByTestId('dissem-book')).not.toHaveAttribute('open');
  });

  it('deletes a contact after confirming, and shows a delete error', async () => {
    vi.mocked(api.deleteContact)
      .mockRejectedValueOnce(new BetaApiError(404, 'Not found.'))
      .mockResolvedValueOnce(undefined);
    const user = await openBook();
    await user.click(screen.getByTestId('dissem-contact-c1-delete'));
    const alert = screen.getByTestId('dissem-contact-delete');
    expect(alert).toHaveTextContent('Delete this contact?');
    expect(alert).toHaveTextContent('RTH Washington');
    await user.click(within(alert).getByTestId('dissem-contact-delete-confirm'));
    expect(await screen.findByTestId('dissem-contact-delete-error')).toHaveTextContent(
      'Not found.',
    );
    await user.click(screen.getByTestId('dissem-contact-delete-confirm'));
    await waitFor(() =>
      expect(screen.queryByTestId('dissem-contact-c1')).not.toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('dissem-contact-c2-delete'));
    await user.click(screen.getByTestId('dissem-contact-delete-cancel'));
    expect(screen.getByTestId('dissem-contact-c2')).toBeInTheDocument();
  });
});

describe('Dissemination drafts and sent log', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
  });

  it('shows an empty drafts list and an empty sent log', async () => {
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-drafts-summary')).toHaveTextContent(
      'No drafts yet.',
    );
    expect(screen.getByTestId('dissem-log-summary')).toHaveTextContent(
      'Nothing sent today.',
    );
    expect(screen.getByTestId('dissem-log-count')).toHaveTextContent('0');
    expect(screen.getByTestId('dissem-log')).toHaveTextContent(
      'Each send records the heading, channel, recipient, time and delivery result.',
    );
  });

  it('opens a draft into the steps', async () => {
    vi.mocked(api.listDrafts).mockResolvedValue([
      DRAFT_SUMMARY,
      { ...DRAFT_SUMMARY, id: 'd2', title: '', heading_tac: null },
    ]);
    vi.mocked(api.getDraft)
      .mockRejectedValueOnce(new BetaApiError(404, 'Not found.'))
      .mockResolvedValueOnce(DRAFT)
      .mockResolvedValueOnce({
        ...DRAFT,
        id: 'd2',
        reports: [{ product: 'TAF', tac: 'TAF TKPK 111700Z 1118/1218 VRB03KT 9999=' }],
        overrides: ['bbb'],
        heading: { ...DRAFT.heading, bbb: null },
        subject: null,
      });
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-drafts-toggle'));
    expect(screen.getByTestId('dissem-drafts-summary')).toHaveTextContent('2 drafts.');
    expect(screen.getByTestId('dissem-draft-d2')).toHaveTextContent('Untitled draft');
    expect(screen.getByTestId('dissem-draft-d2')).toHaveTextContent('1 METAR · EDIS');
    await user.click(screen.getByTestId('dissem-draft-d1-open'));
    expect(await screen.findByTestId('dissem-drafts-error')).toHaveTextContent(
      'Not found.',
    );
    await user.click(screen.getByTestId('dissem-draft-d1-open'));
    expect(await screen.findByTestId('dissem-drafts-status')).toHaveTextContent(
      'Draft opened.',
    );
    expect(screen.getByTestId('dissem-step3-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('dissem-channel-edis')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByTestId('dissem-subject')).toHaveValue('EDIS Message Input');
    await user.click(screen.getByTestId('dissem-step2-toggle'));
    expect(screen.getByTestId('dissem-h-a1a2')).toHaveValue('XX');
    expect(screen.getByTestId('dissem-h-a1a2-tag')).toHaveTextContent('Overridden');
    await user.click(screen.getByTestId('dissem-draft-d2-open'));
    await waitFor(() =>
      expect(screen.getByTestId('dissem-step1')).toHaveTextContent('1 TAF · TAC'),
    );
    await user.click(screen.getByTestId('dissem-step1-toggle'));
    expect(
      screen.getByText('TAF TKPK 111700Z 1118/1218 VRB03KT 9999='),
    ).toBeInTheDocument();
    expect(screen.getByText(METAR)).toBeInTheDocument();
  });

  it('deletes a draft after confirming', async () => {
    vi.mocked(api.listDrafts).mockResolvedValue([
      DRAFT_SUMMARY,
      { ...DRAFT_SUMMARY, id: 'd2', title: '' },
    ]);
    vi.mocked(api.deleteDraft)
      .mockRejectedValueOnce(new BetaApiError(500, 'boom'))
      .mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-drafts-toggle'));
    await user.click(screen.getByTestId('dissem-draft-d2-delete'));
    expect(screen.getByTestId('dissem-draft-delete')).toHaveTextContent(
      'Untitled draft',
    );
    await user.click(screen.getByTestId('dissem-draft-delete-cancel'));
    await user.click(screen.getByTestId('dissem-draft-d1-delete'));
    await user.click(screen.getByTestId('dissem-draft-delete-confirm'));
    expect(await screen.findByTestId('dissem-draft-delete-error')).toHaveTextContent(
      'Could not load this data.',
    );
    await user.click(screen.getByTestId('dissem-draft-delete-confirm'));
    await waitFor(() =>
      expect(screen.queryByTestId('dissem-draft-d1')).not.toBeInTheDocument(),
    );
    expect(api.deleteDraft).toHaveBeenLastCalledWith('tok', 'd1');
  });
});
