/**
 * Privacy page and the first-visit consent banner: ask, choose, reject,
 * change later, copy of the data, delete, failures, and Do Not Track.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17] [Corpus: tests TC-UIR3-PRIVACY]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetConsent, readConsent, storeConsent } from '@/utils/consent';
import * as download from '@/utils/downloadJson';
import * as api from '@/utils/privacyApi';
import * as analytics from '@/utils/usageAnalytics';
import { ConsentBanner } from './ConsentBanner';
import { PrivacyPage } from './PrivacyPage';

const onNavigate = vi.fn();

describe('ConsentBanner', () => {
  let postConsent: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
    onNavigate.mockClear();
    postConsent = vi.spyOn(api, 'postConsent').mockResolvedValue({} as api.ApiConsent);
  });
  afterEach(() => vi.restoreAllMocks());

  it('asks on first visit with three choices and a Privacy link', async () => {
    const user = userEvent.setup();
    render(<ConsentBanner activeView="converter" onNavigate={onNavigate} />);
    const banner = screen.getByTestId('consent-banner');
    expect(banner).toHaveAccessibleName('Can we count how the app is used?');
    expect(
      within(banner).getByRole('button', { name: 'No thanks' }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole('button', { name: 'Allow analytics' }),
    ).toBeInTheDocument();
    await user.click(within(banner).getByRole('link', { name: 'Privacy details' }));
    expect(onNavigate).toHaveBeenCalledWith('privacy');
  });

  it('No thanks records both off and confirms', async () => {
    const user = userEvent.setup();
    render(<ConsentBanner activeView="converter" onNavigate={onNavigate} />);
    await user.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(screen.getByTestId('consent-done')).toHaveTextContent(
      'Analytics is off. Nothing is sent.',
    );
    expect(readConsent()).toMatchObject({
      analytics: false,
      errorReports: false,
      source: 'banner',
    });
    await waitFor(() => expect(postConsent).toHaveBeenCalled());
    await user.click(screen.getByRole('link', { name: 'Change in Privacy' }));
    expect(onNavigate).toHaveBeenCalledWith('privacy');
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('consent-done')).toBeNull();
  });

  it('Allow analytics turns on analytics only and counts page views', async () => {
    const user = userEvent.setup();
    const track = vi.spyOn(analytics, 'trackUsage').mockReturnValue(true);
    const { rerender } = render(
      <ConsentBanner activeView="converter" onNavigate={onNavigate} />,
    );
    expect(track).not.toHaveBeenCalledWith('page_view', '/');
    await user.click(screen.getByRole('button', { name: 'Allow analytics' }));
    expect(screen.getByTestId('consent-done')).toHaveTextContent(
      'Usage analytics is on.',
    );
    expect(readConsent()).toMatchObject({ analytics: true, errorReports: false });
    await waitFor(() => expect(track).toHaveBeenCalledWith('page_view', '/'));
    rerender(<ConsentBanner activeView="catalog" onNavigate={onNavigate} />);
    expect(track).toHaveBeenCalledWith('page_view', '/rule-catalogs');
    rerender(<ConsentBanner activeView="catalog" onNavigate={onNavigate} />);
    expect(
      track.mock.calls.filter((call) => call[1] === '/rule-catalogs'),
    ).toHaveLength(1);
  });

  it.each([
    [false, false, 'Analytics is off. Nothing is sent.'],
    [true, false, 'Usage analytics is on.'],
    [false, true, 'Error reports are on.'],
    [true, true, 'Usage analytics and error reports are on.'],
  ])(
    'Choose with usage=%s errors=%s saves that choice',
    async (usage, errors, text) => {
      const user = userEvent.setup();
      render(<ConsentBanner activeView="converter" onNavigate={onNavigate} />);
      await user.click(screen.getByRole('button', { name: 'Choose' }));
      const choose = screen.getByTestId('consent-choose');
      expect(within(choose).getAllByRole('checkbox')[0]).toBeDisabled();
      expect(within(choose).getAllByRole('checkbox')[0]).toBeChecked();
      if (usage) await user.click(screen.getByTestId('consent-usage'));
      if (errors) await user.click(screen.getByTestId('consent-errors'));
      await user.click(screen.getByRole('button', { name: 'Save my choice' }));
      expect(screen.getByTestId('consent-done')).toHaveTextContent(text);
      expect(readConsent()).toMatchObject({ analytics: usage, errorReports: errors });
    },
  );

  it('Reject all in Choose turns both off', async () => {
    const user = userEvent.setup();
    render(<ConsentBanner activeView="converter" onNavigate={onNavigate} />);
    await user.click(screen.getByRole('button', { name: 'Choose' }));
    await user.click(screen.getByTestId('consent-usage'));
    await user.click(screen.getByRole('button', { name: 'Reject all' }));
    expect(readConsent()).toMatchObject({ analytics: false });
  });

  it('does not ask once a choice is stored, nor under Do Not Track', () => {
    storeConsent({ analytics: false, errorReports: false, source: 'privacy_page' });
    const { unmount } = render(
      <ConsentBanner activeView="converter" onNavigate={onNavigate} />,
    );
    expect(screen.queryByTestId('consent-banner')).toBeNull();
    unmount();
    forgetConsent();
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    try {
      render(<ConsentBanner activeView="converter" onNavigate={onNavigate} />);
      expect(screen.queryByTestId('consent-banner')).toBeNull();
    } finally {
      Object.defineProperty(navigator, 'doNotTrack', {
        value: null,
        configurable: true,
      });
    }
  });

  it('hides when the choice is made on the Privacy page meanwhile', () => {
    render(<ConsentBanner activeView="privacy" onNavigate={onNavigate} />);
    expect(screen.getByTestId('consent-banner')).toBeInTheDocument();
    act(() => {
      storeConsent({ analytics: true, errorReports: false, source: 'privacy_page' });
    });
    expect(screen.queryByTestId('consent-banner')).toBeNull();
  });
});

describe('PrivacyPage', () => {
  let postConsent: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
    onNavigate.mockClear();
    postConsent = vi.spyOn(api, 'postConsent').mockResolvedValue({} as api.ApiConsent);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows Analytics is off with both switches off before any choice', () => {
    render(<PrivacyPage onNavigate={onNavigate} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Privacy and analytics' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('privacy-verdict')).toHaveTextContent('Analytics is off');
    expect(screen.getByRole('switch', { name: 'Usage analytics' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('switch', { name: 'Error reports' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByTestId('privacy-record-line')).toHaveTextContent(
      'You have not chosen yet',
    );
    expect(screen.getByTestId('privacy-record-when')).toHaveTextContent(
      'Not set yet · We ask again after [12 months].',
    );
    expect(screen.getByTestId('privacy-dnt')).toHaveTextContent('none detected');
    expect(screen.queryByTestId('privacy-all-off')).toBeNull();
    expect(screen.getByTestId('privacy-email')).toHaveAttribute(
      'href',
      'mailto:privacy@example.org',
    );
    expect(screen.getByTestId('privacy-notice-placeholder')).toBeInTheDocument();
  });

  it('turns each switch on and off, records it, and Turn all off', async () => {
    const user = userEvent.setup();
    render(<PrivacyPage onNavigate={onNavigate} />);
    await user.click(screen.getByRole('switch', { name: 'Usage analytics' }));
    expect(screen.getByTestId('privacy-verdict')).toHaveTextContent(
      'Usage analytics is on',
    );
    expect(screen.getByTestId('privacy-usage')).toHaveTextContent('On');
    await user.click(screen.getByRole('switch', { name: 'Error reports' }));
    expect(screen.getByTestId('privacy-verdict')).toHaveTextContent(
      'Usage analytics and error reports are on',
    );
    expect(screen.getByTestId('privacy-record-line')).toHaveTextContent(
      'You allowed usage analytics and error reports.',
    );
    expect(postConsent).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        analytics: true,
        errorReports: true,
        source: 'privacy_page',
      }),
    );
    await user.click(screen.getByRole('switch', { name: 'Usage analytics' }));
    expect(screen.getByTestId('privacy-verdict')).toHaveTextContent(
      'Error reports are on',
    );
    await user.click(screen.getByTestId('privacy-all-off'));
    expect(screen.getByTestId('privacy-verdict')).toHaveTextContent('Analytics is off');
    expect(readConsent()).toMatchObject({ analytics: false, errorReports: false });
  });

  it('says the choice is kept locally when the service cannot be reached', async () => {
    const user = userEvent.setup();
    postConsent.mockRejectedValueOnce(new api.PrivacyApiError('down', 0));
    render(<PrivacyPage onNavigate={onNavigate} />);
    await user.click(screen.getByRole('switch', { name: 'Usage analytics' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
    expect(readConsent()).toMatchObject({ analytics: true });
  });

  it('downloads a copy of the data, and says when it fails', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(download, 'downloadJson').mockImplementation(() => undefined);
    const exported = vi.spyOn(api, 'exportPrivacyData').mockResolvedValue({
      client_id: 'c',
      exported_at: 'now',
      consent_history: [{}],
      usage_events: [{}, {}],
      error_reports: [],
    });
    render(<PrivacyPage onNavigate={onNavigate} />);
    await user.click(screen.getByTestId('privacy-export'));
    expect(await screen.findByTestId('privacy-status')).toHaveTextContent(
      '2 usage events, 0 error reports, and 1 consent records',
    );
    expect(save).toHaveBeenCalledWith(
      'tac-to-iwxxm-privacy-data.json',
      expect.objectContaining({ client_id: 'c' }),
    );
    exported.mockRejectedValueOnce(new api.PrivacyApiError('x', 503));
    await user.click(screen.getByTestId('privacy-export'));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be made');
  });

  it('deletes after confirming, turns both off, and reports counts', async () => {
    const user = userEvent.setup();
    storeConsent({ analytics: true, errorReports: true, source: 'banner' });
    const del = vi
      .spyOn(api, 'deletePrivacyData')
      .mockResolvedValue({ deleted_usage_events: 4, deleted_error_reports: 1 });
    render(<PrivacyPage onNavigate={onNavigate} />);
    await user.click(screen.getByTestId('privacy-delete'));
    const dialog = await screen.findByTestId('privacy-delete-dialog');
    expect(dialog).toHaveAccessibleName('Delete your analytics data?');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('privacy-delete-dialog')).toBeNull();
    expect(del).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('privacy-delete'));
    await user.click(await screen.findByTestId('privacy-delete-dialog-confirm'));
    expect(
      await screen.findByText('Your analytics data is deleted'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Both are now off. 4 usage events and 1 error report were deleted.',
      ),
    ).toBeInTheDocument();
    expect(readConsent()).toMatchObject({
      analytics: false,
      errorReports: false,
      source: 'delete',
    });
    await user.click(screen.getByRole('switch', { name: 'Usage analytics' }));
    expect(screen.queryByText('Your analytics data is deleted')).toBeNull();
  });

  it('keeps the choice when delete fails', async () => {
    const user = userEvent.setup();
    storeConsent({ analytics: true, errorReports: false, source: 'banner' });
    vi.spyOn(api, 'deletePrivacyData').mockRejectedValue(
      new api.PrivacyApiError('x', 503),
    );
    render(<PrivacyPage onNavigate={onNavigate} />);
    await user.click(screen.getByTestId('privacy-delete'));
    await user.click(await screen.findByTestId('privacy-delete-dialog-confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was deleted');
    expect(readConsent()).toMatchObject({ analytics: true });
  });

  it('shows the time of the choice, Do Not Track, and the breadcrumb', async () => {
    const user = userEvent.setup();
    storeConsent(
      { analytics: false, errorReports: false, source: 'banner' },
      new Date('2026-12-18T14:59:00Z'),
    );
    localStorage.setItem(
      'tac-to-iwxxm.app-preferences',
      JSON.stringify({ showLocalTime: false }),
    );
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    try {
      render(<PrivacyPage onNavigate={onNavigate} />);
      expect(screen.getByTestId('privacy-record-when')).toHaveTextContent(
        'Set 18 Dec 2026, 14:59 UTC',
      );
      expect(screen.getByTestId('privacy-dnt')).toHaveTextContent('detected');
      expect(screen.getByTestId('privacy-record-line')).toHaveTextContent(
        'You said no to analytics.',
      );
    } finally {
      Object.defineProperty(navigator, 'doNotTrack', {
        value: null,
        configurable: true,
      });
    }
    await user.click(screen.getByRole('link', { name: 'Profile' }));
    expect(onNavigate).toHaveBeenCalledWith('profile');
    const usage = screen.getByTestId('privacy-usage');
    await user.click(within(usage).getByText('What is collected'));
    expect(within(usage).getByText('Never collected')).toBeVisible();
  });
});
