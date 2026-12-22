/**
 * Dissemination page: guest lock, loading, errors, Beta notice and step 1.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/disseminationApi';
import { METAR, session, setupDissemMocks } from '@/test/dissemFixtures';
import { DisseminationPage } from './DisseminationPage';

vi.mock('@/utils/disseminationApi');

/**
 * Render the signed-in page and wait for it.
 *
 * @returns Navigate mock
 */
async function renderReady() {
  const onNavigate = vi.fn();
  render(<DisseminationPage onNavigate={onNavigate} accessToken="tok" />);
  await screen.findByTestId('dissem-steps');
  return onNavigate;
}

describe('DisseminationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
  });

  it('shows the lock panel to a guest and links to sign-in pages', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<DisseminationPage onNavigate={onNavigate} />);
    expect(
      screen.getByRole('heading', { name: 'Sign in to send reports' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dissem-beta-notice')).not.toBeInTheDocument();
    for (const n of [1, 2, 3]) {
      expect(screen.getByTestId(`dissem-locked-step${n}`)).toHaveTextContent(
        'Needs sign-in',
      );
    }
    await user.click(screen.getByTestId('dissem-create-account'));
    await user.click(screen.getByTestId('dissem-sign-in'));
    await user.click(screen.getByTestId('dissem-convert-link'));
    expect(onNavigate.mock.calls.map((call) => call[0])).toEqual([
      'register',
      'login',
      'converter',
    ]);
    expect(api.getDissemStatus).not.toHaveBeenCalled();
  });

  it('shows loading, then the notice and step 1 with reports', async () => {
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(screen.getByTestId('dissem-loading')).toHaveTextContent('Loading…');
    await screen.findByTestId('dissem-steps');
    expect(screen.getByTestId('dissem-beta-notice')).toHaveTextContent(
      'You can prepare a bulletin here, but sending is not connected yet.',
    );
    expect(screen.getByTestId('dissem-beta-tag')).toBeInTheDocument();
    const step1 = screen.getByTestId('dissem-step1');
    expect(within(step1).getByTestId('dissem-step1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(step1).getByText(METAR)).toBeInTheDocument();
    expect(within(step1).getByText('Passed')).toBeInTheDocument();
    expect(within(step1).getByText('Failed')).toBeInTheDocument();
    expect(screen.getByTestId('dissem-pick-s1:0-check')).toBeChecked();
    expect(step1).toHaveTextContent('1 METAR · TAC');
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent('Not started yet.');
    expect(api.listDissemSessions).toHaveBeenCalledWith('tok', expect.any(AbortSignal));
  });

  it('says to sign in again on 401', async () => {
    vi.mocked(api.getDissemStatus).mockRejectedValue(
      new BetaApiError(401, 'Sign in again.'),
    );
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={onNavigate} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-error-text')).toHaveTextContent(
      'Your session has ended. Sign in again.',
    );
    await user.click(screen.getByTestId('dissem-error-sign-in'));
    expect(onNavigate).toHaveBeenCalledWith('login');
  });

  it('shows the load error and retries', async () => {
    vi.mocked(api.listContacts).mockRejectedValueOnce(new BetaApiError(0, 'x'));
    const user = userEvent.setup();
    render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('dissem-error-text')).toHaveTextContent(
      'Could not load this data.',
    );
    await user.click(screen.getByTestId('dissem-retry'));
    expect(await screen.findByTestId('dissem-steps')).toBeInTheDocument();
  });

  it('ignores answers after leaving the page', async () => {
    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(api.getDissemStatus).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const first = render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    first.unmount();
    fail(new Error('late'));
    vi.mocked(api.getDissemStatus).mockReturnValue(new Promise(() => undefined));
    const second = render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    second.unmount();
    await waitFor(() => expect(api.getDissemStatus).toHaveBeenCalledTimes(2));
  });

  it('ignores a late success after leaving the page', async () => {
    let ok: (value: api.DissemStatus) => void = () => undefined;
    vi.mocked(api.getDissemStatus).mockReturnValue(
      new Promise((resolve) => {
        ok = resolve;
      }),
    );
    const view = render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
    view.unmount();
    ok({ sending_connected: false, channels: [], sent_log: [] });
    await Promise.resolve();
    expect(screen.queryByTestId('dissem-steps')).not.toBeInTheDocument();
  });

  it('shows the empty state with a link to Convert', async () => {
    vi.mocked(api.listDissemSessions).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
    });
    const onNavigate = await renderReady();
    const user = userEvent.setup();
    expect(screen.getByTestId('dissem-reports-empty')).toHaveTextContent(
      'You have no converted reports yet.',
    );
    await user.click(screen.getByTestId('dissem-add-from'));
    expect(onNavigate).toHaveBeenCalledWith('converter');
    await user.click(screen.getByTestId('dissem-next-2'));
    expect(screen.getByTestId('dissem-pick-error')).toHaveTextContent(
      'Choose at least one report.',
    );
    expect(api.buildHeading).not.toHaveBeenCalled();
  });

  it('chooses reports and format, then moves to step 2', async () => {
    await renderReady();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('dissem-pick-s1:0-check'));
    await user.click(screen.getByTestId('dissem-next-2'));
    expect(screen.getByTestId('dissem-pick-error')).toBeInTheDocument();
    await user.click(screen.getByTestId('dissem-pick-s2:0-check'));
    expect(screen.queryByTestId('dissem-pick-error')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('dissem-pick-s1:0-check'));
    await user.click(screen.getByTestId('dissem-format-both'));
    expect(screen.getByTestId('dissem-step1')).toHaveTextContent(
      '1 METAR, 1 TAF · Both',
    );
    await user.click(screen.getByTestId('dissem-format-iwxxm'));
    await user.click(screen.getByTestId('dissem-next-2'));
    expect(screen.getByTestId('dissem-step2-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('dissem-step1-tag')).toHaveTextContent('✓Done');
    expect(screen.getByTestId('dissem-step1')).toHaveTextContent(
      '1 METAR, 1 TAF · IWXXM',
    );
    await user.click(screen.getByTestId('dissem-step1-toggle'));
    expect(screen.getByTestId('dissem-step1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('builds report rows from History without repeats or other products', async () => {
    vi.mocked(api.listDissemSessions).mockResolvedValue({
      items: [
        session('a', [
          { tac_input: METAR, xml: '<x/>' },
          { tac_input: METAR },
          { tac_input: '' },
        ]),
        session('b', [{ tac_input: 'SIGMET X' }], { product: 'sigmet' }),
        session(
          'c',
          [{ content: '<x/>' }, { tac_input: 'TTPP 1 2', content: '<x/>' }],
          { status: 'failed' },
        ),
      ],
      total: 3,
      page: 1,
      limit: 50,
    });
    await renderReady();
    const rows = screen.getAllByTestId(/^dissem-pick-[a-z0-9]+:\d+$/);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('METAR');
    expect(rows[1]).toHaveTextContent('Failed');
  });
});
