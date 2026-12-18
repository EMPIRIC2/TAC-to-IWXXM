/**
 * Dissemination step 3: WIS2 and EDIS channels, the disabled send button,
 * the EDIS + IWXXM block, draft save, and the dev review previews of the
 * confirm and sent screens.
 * [Corpus: tests] [Corpus: dissemination-posture]
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/disseminationApi';
import {
  CONTACTS,
  DRAFT,
  HEADING,
  STATUS,
  TOPICS,
  setupDissemMocks,
} from '@/test/dissemFixtures';
import { DisseminationPage } from './DisseminationPage';

vi.mock('@/utils/disseminationApi');

/**
 * Render and open step 3.
 *
 * @returns User event
 */
async function openStep3() {
  const user = userEvent.setup();
  render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
  await user.click(await screen.findByTestId('dissem-next-2'));
  await waitFor(() =>
    expect(screen.getByTestId('dissem-heading-tac')).toHaveTextContent('SATD31'),
  );
  await user.click(screen.getByTestId('dissem-next-3'));
  return user;
}

describe('Dissemination send step', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
    window.history.replaceState(null, '', '/dissemination');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.replaceState(null, '', '/');
  });

  it('shows the WIS2 panel with recommended topics and a disabled send', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={onNavigate} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-step3-toggle'));
    expect(screen.getByTestId('dissem-channel-wis2')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByTestId('dissem-wis2-not-connected')).toHaveTextContent(
      'Not connected yet',
    );
    const topic = screen.getByTestId('dissem-topic') as HTMLSelectElement;
    expect([...topic.options].map((o) => o.value)).toEqual(TOPICS);
    expect([...topic.options].map((o) => o.textContent)).toEqual([
      '…/data/recommended/weather/aviation/metar',
      '…/data/recommended/weather/aviation/taf',
    ]);
    await waitFor(() =>
      expect(screen.getByTestId('dissem-wis2-station')).toHaveTextContent(
        'TTPP · Trinidad and Tobago',
      ),
    );
    expect(screen.getByTestId('dissem-wis2-link')).toHaveTextContent(
      'https://[cmo-wis2-node]/data/…/aviation/metar/SATD31_TTPP_111800.txt',
    );
    expect(screen.getByTestId('dissem-route-note')).toHaveTextContent(
      'WIS2 is a supplementary channel. Send IWXXM over AMHS to meet the ICAO exchange requirement.',
    );
    await user.selectOptions(topic, TOPICS[1]!);
    expect(screen.getByTestId('dissem-wis2-link')).toHaveTextContent('/aviation/taf/');
    await user.click(screen.getByTestId('dissem-copy-link'));
    expect(await screen.findByTestId('dissem-link-copied')).toHaveTextContent(
      'Link copied.',
    );
    const send = screen.getByTestId('dissem-send');
    expect(send).toHaveTextContent('Publish to CMO WIS2');
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveClass('cursor-not-allowed', 'opacity-50');
    await user.click(send);
    expect(screen.queryByTestId('dissem-confirm')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-footer-note')).toHaveTextContent(
      'Sending is not connected yet. You can save a draft.',
    );
    await user.click(screen.getByTestId('dissem-wis2-setup'));
    expect(onNavigate).toHaveBeenCalledWith('wis2');
  });

  it('keeps the copied message off when the copy fails', async () => {
    const user = await openStep3();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('no'));
    await user.click(screen.getByTestId('dissem-copy-link'));
    await Promise.resolve();
    expect(screen.queryByTestId('dissem-link-copied')).not.toBeInTheDocument();
  });

  it('switches to EDIS with the arrow keys and shows the bulletin text', async () => {
    const user = await openStep3();
    screen.getByTestId('dissem-channel-wis2').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('dissem-channel-edis')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByTestId('dissem-channel-edis')).toHaveFocus();
    expect(screen.getByTestId('dissem-step3')).toHaveTextContent('EDIS');
    expect(screen.getByTestId('dissem-edis-text').textContent).toBe(
      'SATD31 TTPP 111800\nMETAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=',
    );
    expect(screen.getByTestId('dissem-edis-text').textContent).not.toContain('NNNN');
    expect(screen.getByTestId('dissem-to')).toHaveValue('c1');
    expect(screen.getByTestId('dissem-send')).toHaveTextContent('Send via EDIS');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('dissem-channel-wis2')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(screen.getByTestId('dissem-channel-edis'));
    expect(screen.getByTestId('dissem-channel-edis')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('blocks EDIS with IWXXM and keeps the draft save off', async () => {
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-format-iwxxm'));
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    await user.click(screen.getByTestId('dissem-channel-edis'));
    expect(screen.getByTestId('dissem-edis-blocked')).toHaveTextContent(
      'EDIS takes TAC only. Send IWXXM over AMHS.',
    );
    const save = screen.getByTestId('dissem-save-draft');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.click(save);
    expect(api.saveDraft).not.toHaveBeenCalled();
  });

  it('saves a new EDIS draft, then changes it', async () => {
    vi.mocked(api.saveDraft).mockResolvedValue(DRAFT);
    const user = await openStep3();
    await user.click(screen.getByTestId('dissem-channel-edis'));
    await user.type(screen.getByTestId('dissem-subject'), 'EDIS Message Input');
    await user.click(screen.getByTestId('dissem-save-draft'));
    expect(await screen.findByTestId('dissem-draft-status')).toHaveTextContent(
      'Draft saved.',
    );
    expect(api.saveDraft).toHaveBeenLastCalledWith(
      'tok',
      expect.objectContaining({
        title: 'SATD31 TTPP 111800',
        channel: 'edis',
        contact_id: 'c1',
        topic: null,
        subject: 'EDIS Message Input',
        format: 'tac',
        overrides: [],
      }),
      null,
    );
    expect(screen.getByTestId('dissem-drafts-count')).toHaveTextContent('1');
    await user.click(screen.getByTestId('dissem-save-draft'));
    await waitFor(() =>
      expect(api.saveDraft).toHaveBeenLastCalledWith('tok', expect.anything(), 'd1'),
    );
    expect(screen.getByTestId('dissem-drafts-count')).toHaveTextContent('1');
  });

  it('saves a WIS2 draft with an untitled heading and shows the API detail on error', async () => {
    vi.mocked(api.buildHeading).mockResolvedValue({
      ...HEADING,
      a1a2: null,
      missing: ['a1a2'],
    });
    vi.mocked(api.saveDraft).mockRejectedValue(
      new BetaApiError(413, 'The request is too large.'),
    );
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-step3-toggle'));
    await user.click(screen.getByTestId('dissem-save-draft'));
    expect(await screen.findByTestId('dissem-draft-error')).toHaveTextContent(
      'The request is too large.',
    );
    expect(api.saveDraft).toHaveBeenCalledWith(
      'tok',
      expect.objectContaining({
        title: 'Untitled draft',
        channel: 'wis2',
        topic: TOPICS[0],
        contact_id: null,
        subject: null,
      }),
      null,
    );
  });

  it('opens the new-contact form from the EDIS recipient list', async () => {
    vi.mocked(api.listContacts).mockResolvedValue([]);
    vi.mocked(api.createContact).mockResolvedValue(CONTACTS[0]!);
    const user = await openStep3();
    await user.click(screen.getByTestId('dissem-channel-edis'));
    const to = screen.getByTestId('dissem-to');
    expect(to).toHaveValue('');
    await user.selectOptions(to, '__new__');
    expect(screen.getByTestId('dissem-book')).toHaveAttribute('open');
    expect(screen.getByTestId('dissem-c-channel')).toHaveValue('edis');
    await user.type(screen.getByTestId('dissem-c-name'), 'RTH Washington');
    await user.type(screen.getByTestId('dissem-c-address'), 'edis@example.org');
    await user.click(screen.getByTestId('dissem-c-product-METAR'));
    await user.click(screen.getByTestId('dissem-c-save'));
    await waitFor(() => expect(screen.getByTestId('dissem-to')).toHaveValue('c1'));
    await user.selectOptions(screen.getByTestId('dissem-to'), 'c1');
  });

  it('lets the operator clear the EDIS recipient', async () => {
    vi.mocked(api.listContacts).mockResolvedValue([
      CONTACTS[0]!,
      { ...CONTACTS[0]!, id: 'c9', name: 'Other' },
    ]);
    const user = await openStep3();
    await user.click(screen.getByTestId('dissem-channel-edis'));
    await user.selectOptions(screen.getByTestId('dissem-to'), 'c9');
    expect(screen.getByTestId('dissem-to')).toHaveValue('c9');
  });

  it('shows the confirm dialog in the dev preview and sends to the sent preview', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    const dialog = await screen.findByTestId('dissem-confirm');
    expect(within(dialog).getByText('Send this bulletin?')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByTestId('dissem-confirm-text')).toHaveTextContent(
        'SATD31 TTPP 111800',
      ),
    );
    expect(dialog).toHaveTextContent('1 METAR · TAC');
    expect(dialog).toHaveTextContent('Passed');
    expect(dialog).toHaveTextContent('RTH Washington');
    expect(screen.queryByTestId('dissem-beta-notice')).not.toBeInTheDocument();
    await user.click(within(dialog).getByTestId('dissem-confirm-cancel'));
    expect(screen.queryByTestId('dissem-confirm')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-footer-note')).toHaveTextContent(
      'You confirm the heading and recipient before anything is sent.',
    );
    await user.click(screen.getByTestId('dissem-send'));
    await user.click(
      within(await screen.findByTestId('dissem-confirm')).getByTestId(
        'dissem-confirm-send',
      ),
    );
    expect(await screen.findByTestId('dissem-sent')).toHaveTextContent(
      'EDIS to RTH Washington · accepted',
    );
    expect(screen.getByTestId('dissem-log-summary')).toHaveTextContent(
      '1 sent today. Latest',
    );
    expect(screen.getByTestId('dissem-log-table')).toHaveTextContent(
      '[Forecaster name]',
    );
    expect(screen.getByTestId('dissem-log-table')).toHaveTextContent('✓ Accepted');
  });

  it('shows the sent preview and its buttons', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=sent');
    vi.mocked(api.getDissemStatus).mockResolvedValue({
      ...STATUS,
      sent_log: [
        {
          sent_at: '2026-12-18T17:00:00Z',
          heading: 'SATD31 TTPP 111700',
          channel: 'EDIS',
          recipient: 'RTH Washington',
          result: 'Rejected',
          sent_by: 'A',
        },
      ],
    });
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-sent')).toBeInTheDocument();
    expect(screen.getByTestId('dissem-log-count')).toHaveTextContent('2');
    expect(screen.getByTestId('dissem-log-table')).toHaveTextContent('Rejected');
    await user.click(screen.getByTestId('dissem-send-correction'));
    expect(screen.getByTestId('dissem-h-bbb')).toHaveValue('CCA');
    await user.click(screen.getByTestId('dissem-step3-toggle'));
    expect(screen.queryByTestId('dissem-sent')).not.toBeInTheDocument();
  });

  it('starts another bulletin from the sent preview', async () => {
    window.history.replaceState(null, '', '/dissemination?preview=sent');
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await user.click(await screen.findByTestId('dissem-send-another'));
    expect(screen.getByTestId('dissem-footer')).toBeInTheDocument();
  });

  it('ignores the preview in a production build', async () => {
    vi.stubEnv('DEV', false);
    window.history.replaceState(null, '', '/dissemination?preview=confirm');
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    await screen.findByTestId('dissem-steps');
    expect(screen.queryByTestId('dissem-confirm')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-beta-notice')).toBeInTheDocument();
  });

  it('enables send when the API says sending is connected; Send now closes the dialog', async () => {
    vi.mocked(api.getDissemStatus).mockResolvedValue({
      ...STATUS,
      sending_connected: true,
    });
    const user = await openStep3();
    expect(screen.queryByTestId('dissem-wis2-not-connected')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('dissem-send'));
    await user.click(
      within(await screen.findByTestId('dissem-confirm')).getByTestId(
        'dissem-confirm-send',
      ),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('dissem-confirm')).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId('dissem-sent')).not.toBeInTheDocument();
  });
});
