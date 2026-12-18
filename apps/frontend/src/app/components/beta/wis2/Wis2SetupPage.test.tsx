/**
 * WIS2 setup page: signed out, loading, load error, verdict, steps and the
 * side panel with the leave-site alert.
 * [Corpus: tests] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emptyWis2Setup, makeWis2Setup } from '@/test/wis2SetupFixtures';
import { BetaApiError } from '@/utils/betaApi';
import { BETA_LOAD_FAILED } from '@/utils/betaPagesCopy';
import { fetchWis2Setup, type Wis2Setup } from '@/utils/wis2SetupApi';
import { WIS2_TEXT } from '@/utils/wis2SetupCopy';
import { Wis2SetupPage } from './Wis2SetupPage';

vi.mock('@/utils/wis2SetupApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/wis2SetupApi')>()),
  fetchWis2Setup: vi.fn(),
  saveWis2Setup: vi.fn(),
}));

const fetchMock = vi.mocked(fetchWis2Setup);

/**
 * Render the page signed in with a setup.
 *
 * @param setup - Saved setup
 * @returns Navigate spy
 */
async function renderReady(setup: Wis2Setup = makeWis2Setup()) {
  fetchMock.mockResolvedValue(setup);
  const onNavigate = vi.fn();
  render(<Wis2SetupPage onNavigate={onNavigate} accessToken="tok" />);
  await screen.findByTestId('wis2-verdict');
  return onNavigate;
}

beforeEach(() => {
  fetchMock.mockReset();
});

describe('Wis2SetupPage signed out', () => {
  it('shows the locked panel and links to sign in', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Wis2SetupPage onNavigate={onNavigate} />);
    expect(
      screen.getByRole('heading', { name: WIS2_TEXT.lockedHead }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('wis2-verdict')).toBeNull();
    expect(screen.getAllByText(WIS2_TEXT.needsSignIn)).toHaveLength(3);
    expect(screen.getByTestId('wis2-supplementary')).toHaveTextContent(
      WIS2_TEXT.supplementary,
    );
    expect(screen.getByTestId('wis2-website-panel')).toBeInTheDocument();
    await user.click(screen.getByTestId('wis2-sign-in'));
    await user.click(screen.getByTestId('wis2-register'));
    await user.click(screen.getByTestId('wis2-crumb-profile'));
    expect(onNavigate.mock.calls.map((call) => call[0])).toEqual([
      'login',
      'register',
      'profile',
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Wis2SetupPage load', () => {
  it('shows loading, then the page', async () => {
    let resolve: (setup: Wis2Setup) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(screen.getByTestId('wis2-loading')).toHaveAttribute('role', 'status');
    expect(fetchMock).toHaveBeenCalledWith('tok', expect.any(AbortSignal));
    await act(async () => resolve(makeWis2Setup()));
    expect(screen.getByTestId('wis2-verdict')).toBeInTheDocument();
  });

  it('shows a load error and tries again', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new BetaApiError(0, 'x'));
    fetchMock.mockResolvedValueOnce(makeWis2Setup());
    render(<Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(BETA_LOAD_FAILED);
    await user.click(screen.getByTestId('wis2-retry'));
    expect(await screen.findByTestId('wis2-verdict')).toBeInTheDocument();
  });

  it('says to sign in again on 401', async () => {
    fetchMock.mockRejectedValue(new BetaApiError(401, 'x'));
    render(<Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />);
    expect(await screen.findByTestId('wis2-load-error')).toHaveTextContent(
      WIS2_TEXT.error401,
    );
  });

  it('ignores the abort when the page closes during the load', async () => {
    fetchMock.mockImplementation(
      (_token, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const { unmount } = render(
      <Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />,
    );
    unmount();
    await act(async () => undefined);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Wis2SetupPage verdict and steps', () => {
  it('shows Not connected with 2 of 3 steps and opens step 2 first', async () => {
    const user = userEvent.setup();
    await renderReady();
    const verdict = screen.getByTestId('wis2-verdict');
    expect(verdict).toHaveAttribute('data-tone', 'warn');
    expect(within(verdict).getByRole('status')).toHaveTextContent(
      'Not connected yet. 2 of 3 steps done',
    );
    expect(verdict).toHaveTextContent(WIS2_TEXT.verdictNext2);
    expect(screen.queryByText(/Connected to the CMO node/)).toBeNull();
    expect(screen.getByTestId('wis2-step-2-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('wis2-step-1-state')).toHaveTextContent('✓ Done');
    expect(screen.getByTestId('wis2-step-2-state')).toHaveTextContent('To do');
    expect(screen.getByTestId('wis2-step-4-state')).toHaveTextContent('Optional');
    expect(screen.getByTestId('wis2-step-3')).toHaveTextContent(
      'METAR, SPECI and TAF · IWXXM and TAC · 1 station',
    );
    await user.click(screen.getByTestId('wis2-step-2-toggle'));
    expect(screen.getByTestId('wis2-step-2-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByTestId('wis2-verdict-go'));
    expect(screen.getByTestId('wis2-step-2-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('opens step 1 first for an empty setup and says Not saved yet', async () => {
    const user = userEvent.setup();
    await renderReady(emptyWis2Setup());
    expect(screen.getByTestId('wis2-verdict')).toHaveTextContent('0 of 3 steps done');
    expect(screen.getByTestId('wis2-verdict-go')).toHaveTextContent('Go to step 1');
    expect(screen.getByTestId('wis2-step-1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('wis2-centre-id')).toHaveAttribute(
      'aria-describedby',
      'wis2-centre-id-hint',
    );
    expect(screen.getByText(WIS2_TEXT.centreIdHint)).toBeInTheDocument();
    expect(screen.getByTestId('wis2-save-status')).toHaveTextContent(
      WIS2_TEXT.notSaved,
    );
    await user.click(screen.getByTestId('wis2-step-3-toggle'));
    expect(screen.getByTestId('wis2-topics-empty')).toHaveTextContent(
      WIS2_TEXT.topicsEmpty,
    );
  });

  it('step 2 collects no sign-in details', async () => {
    await renderReady();
    const step = screen.getByTestId('wis2-step-2');
    expect(within(step).getByTestId('wis2-node-address')).toHaveTextContent(
      '[cmo-wis2-node]',
    );
    expect(within(step).getByText(WIS2_TEXT.nodeAddressHint)).toBeInTheDocument();
    expect(within(step).getByTestId('wis2-credentials-note')).toHaveTextContent(
      WIS2_TEXT.credentialsNote,
    );
    expect(within(step).getByTestId('wis2-not-connected-tag')).toHaveTextContent(
      'Not connected yet',
    );
    expect(within(step).getByTestId('wis2-test-connection')).toBeDisabled();
    expect(within(step).getByTestId('wis2-connection-status')).toHaveAttribute(
      'role',
      'status',
    );
    expect(step.querySelector('input')).toBeNull();
  });

  it('step 3 lists the recommended topics and missing topics', async () => {
    const user = userEvent.setup();
    await renderReady(
      makeWis2Setup({ topics_missing: [{ product: 'sigmet', note: 'No topic.' }] }),
    );
    await user.click(screen.getByTestId('wis2-step-3-toggle'));
    const topics = screen.getByTestId('wis2-topics');
    expect(topics).toHaveTextContent('/data/recommended/weather/aviation/metar');
    expect(topics).not.toHaveTextContent('/data/core/');
    expect(
      screen.getByText(/\[Confirm the topic names with CMO\]/),
    ).toBeInTheDocument();
    expect(screen.getByTestId('wis2-topic-missing-sigmet')).toHaveTextContent(
      'SIGMET has no WIS2 aviation topic yet',
    );
    expect(screen.getByTestId('wis2-product-metar-speci')).toBeChecked();
    expect(screen.getByTestId('wis2-product-sigmet')).not.toBeChecked();
    expect(screen.getByTestId('wis2-stations')).toHaveValue('choose');
    expect(screen.getByTestId('wis2-station-list')).toHaveValue('TTPP');
  });

  it('step 4 puts Recommended first and warns on Core', async () => {
    const user = userEvent.setup();
    await renderReady(
      makeWis2Setup({
        catalogue: { title: 'Aviation', data_policy: 'recommended', description: '' },
        steps: {
          centre: 'done',
          connection: 'not_connected',
          publish: 'done',
          catalogue: 'done',
        },
        warnings: [WIS2_TEXT.coreWarning, 'Check the licence.'],
      }),
    );
    expect(screen.getByTestId('wis2-step-4-state')).toHaveTextContent('✓ Done');
    expect(screen.getByTestId('wis2-warning')).toHaveTextContent('Check the licence.');
    await user.click(screen.getByTestId('wis2-step-4-toggle'));
    const policy = screen.getByTestId('wis2-data-policy');
    expect([...policy.querySelectorAll('option')].map((o) => o.value)).toEqual([
      'recommended',
      'core',
    ]);
    expect(screen.queryByTestId('wis2-core-warning')).toBeNull();
    await user.selectOptions(policy, 'core');
    expect(screen.getByTestId('wis2-core-warning')).toHaveTextContent(
      WIS2_TEXT.coreWarning,
    );
    expect(policy).toHaveAttribute('aria-describedby', 'wis2-core-warning');
    expect(screen.getByText(WIS2_TEXT.catalogueConfirm)).toBeInTheDocument();
  });
});

describe('Wis2SetupPage side panel', () => {
  it('opens the leave-site alert and stays', async () => {
    const user = userEvent.setup();
    const onNavigate = await renderReady();
    expect(screen.getByTestId('wis2-link-community')).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByTestId('wis2-link-wis2box')).toHaveAttribute(
      'rel',
      expect.stringContaining('noopener'),
    );
    await user.click(screen.getByTestId('wis2-open-website'));
    const dialog = screen.getByRole('alertdialog', { name: WIS2_TEXT.leaveTitle });
    expect(dialog).toHaveTextContent('You are going to wmo.int');
    await user.click(screen.getByTestId('wis2-leave-stay'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await user.click(screen.getByTestId('wis2-dissemination-link'));
    expect(onNavigate).toHaveBeenCalledWith('dissemination');
  });

  it('continues to wmo.int in a new tab', async () => {
    const user = userEvent.setup();
    await renderReady();
    await user.click(screen.getByTestId('wis2-open-website'));
    const go = screen.getByTestId('wis2-leave-continue');
    expect(go).toHaveAttribute(
      'href',
      'https://wmo.int/activities/wmo-information-system-wis',
    );
    expect(go).toHaveAttribute('target', '_blank');
    expect(go).toHaveAttribute('rel', expect.stringContaining('noopener'));
    go.addEventListener('click', (event) => event.preventDefault());
    await user.click(go);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
