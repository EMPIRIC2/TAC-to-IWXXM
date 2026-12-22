/**
 * Profile: signed out and signed in states, details, password, sign out,
 * sign out everywhere, export, clear, delete account, links and setup.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18] [Corpus: tests TC-UIR3-PROFILE]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as account from '@/utils/accountApi';
import { forgetConsent, storeConsent } from '@/utils/consent';
import * as download from '@/utils/downloadJson';
import * as localData from '@/utils/localData';
import { PREFS_OPEN_SECTION_KEY } from '@/utils/preferencesDraft';
import * as logout from '@/utils/supabase/logout';
import { ProfilePage } from './ProfilePage';

const details: account.AccountDetails = {
  name: 'Ana Forde',
  email: 'ana@met.example',
  organisation: 'Met Service',
  passwordChangedAt: '2026-12-01T10:00:00Z',
  lastSignInAt: '2026-12-18T09:00:00Z',
};

const onNavigate = vi.fn();
const onSignedOut = vi.fn();
const renderProfile = (signedIn: boolean) =>
  render(
    <ProfilePage
      onNavigate={onNavigate}
      isGuest={!signedIn}
      userEmail={signedIn ? 'ana@met.example' : ''}
      accessToken={signedIn ? 'tok' : undefined}
      onSignedOut={onSignedOut}
    />,
  );

const head = (testId: string) =>
  within(screen.getByTestId(testId)).getAllByRole('button')[0]!;

describe('ProfilePage signed out', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    forgetConsent();
    onNavigate.mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the not-signed-in panel, links, WIS2 locked, and setup to do', async () => {
    const user = userEvent.setup();
    renderProfile(false);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('profile-account-out')).toHaveTextContent(
      'You are not signed in',
    );
    await user.click(screen.getByTestId('profile-sign-in'));
    expect(onNavigate).toHaveBeenCalledWith('login');
    await user.click(screen.getByTestId('profile-create-account'));
    expect(onNavigate).toHaveBeenCalledWith('register');
    expect(screen.queryByTestId('profile-details')).toBeNull();
    expect(screen.queryByTestId('profile-security')).toBeNull();
    expect(screen.getByTestId('profile-wis2-out')).toHaveTextContent(
      'Sign in to set up publishing to WIS2.',
    );
    expect(screen.getByTestId('workbench-open-preferences')).toHaveTextContent(
      'Standard colours and text · UTC with local time · auto-detect report type.',
    );
    expect(screen.getByTestId('profile-open-privacy')).toHaveTextContent(
      'Analytics is off. Nothing is sent.',
    );
    const setup = screen.getByTestId('profile-setup');
    expect(within(setup).getAllByText('To do')).toHaveLength(4);
    expect(setup).toHaveTextContent('Sign in to sync settings and to send bulletins.');
    await user.click(head('profile-data'));
    expect(screen.getByTestId('profile-delete-account')).toBeDisabled();
    expect(screen.getByText(/Sign in to delete your account/)).toBeInTheDocument();
  });

  it('opens Preferences at Beta from the Beta row', async () => {
    const user = userEvent.setup();
    storeConsent({ analytics: true, errorReports: false, source: 'banner' });
    renderProfile(false);
    expect(screen.getByTestId('profile-open-privacy')).toHaveTextContent(
      'Usage analytics is on.',
    );
    expect(
      within(screen.getByTestId('profile-setup')).getByText('Done'),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('profile-open-beta'));
    expect(sessionStorage.getItem(PREFS_OPEN_SECTION_KEY)).toBe('b');
    expect(onNavigate).toHaveBeenCalledWith('preferences');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await user.click(screen.getByTestId('profile-open-beta'));
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('exports and clears local data after confirming', async () => {
    const user = userEvent.setup();
    vi.spyOn(localData, 'buildDataExport').mockResolvedValue({} as never);
    const save = vi.spyOn(download, 'downloadJson').mockImplementation(() => undefined);
    const clear = vi.spyOn(localData, 'clearLocalData').mockResolvedValue(1);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    renderProfile(false);
    await user.click(head('profile-data'));
    await user.click(screen.getByTestId('profile-export'));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(screen.getByTestId('profile-data-status')).toHaveTextContent('downloaded');
    vi.mocked(localData.buildDataExport).mockRejectedValueOnce(new Error('x'));
    await user.click(screen.getByTestId('profile-export'));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be made');
    await user.click(screen.getByTestId('profile-clear'));
    await user.click(await screen.findByTestId('profile-clear-dialog-confirm'));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(clear).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('ProfilePage signed in', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetConsent();
    onNavigate.mockClear();
    onSignedOut.mockClear();
    vi.spyOn(account, 'loadAccountDetails').mockResolvedValue(details);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the account with initials and the setup done', async () => {
    renderProfile(true);
    expect(await screen.findByTestId('profile-name')).toHaveTextContent('Ana Forde');
    const panel = screen.getByTestId('profile-account-in');
    expect(panel).toHaveTextContent('AF');
    expect(panel).toHaveTextContent('ana@met.example · Met Service');
    expect(panel).toHaveTextContent(/Signed in · synced \d\d:\d\d UTC/);
    expect(
      within(screen.getByTestId('profile-setup')).getAllByText('Done'),
    ).toHaveLength(2);
    expect(screen.getByTestId('profile-open-wis2')).toHaveTextContent(
      'Not connected yet.',
    );
  });

  it('says when the account cannot be loaded', async () => {
    vi.mocked(account.loadAccountDetails).mockRejectedValueOnce(new Error('x'));
    renderProfile(true);
    expect(await screen.findByTestId('profile-load-failed')).toBeInTheDocument();
    expect(screen.getByTestId('profile-account-in')).toHaveTextContent(
      'ana@met.example',
    );
  });

  it('ignores a load that ends after the page closed', async () => {
    let resolve: (value: account.AccountDetails) => void = () => undefined;
    vi.mocked(account.loadAccountDetails).mockReturnValueOnce(
      new Promise((r) => (resolve = r)),
    );
    const { unmount } = renderProfile(true);
    unmount();
    await act(async () => resolve(details));
    let reject: (reason: unknown) => void = () => undefined;
    vi.mocked(account.loadAccountDetails).mockReturnValueOnce(
      new Promise((_r, rj) => (reject = rj)),
    );
    const second = renderProfile(true);
    second.unmount();
    await act(async () => reject(new Error('late')));
  });

  it('saves details, validates, and says a new email needs confirming', async () => {
    const user = userEvent.setup();
    const save = vi
      .spyOn(account, 'saveAccountDetails')
      .mockResolvedValue({ emailConfirmationSent: false });
    renderProfile(true);
    await screen.findByTestId('profile-name');
    await user.click(head('profile-details'));
    const email = screen.getByTestId('profile-field-email');
    await user.clear(email);
    await user.type(email, 'not-an-email');
    await user.click(screen.getByTestId('profile-save-details'));
    expect(screen.getByTestId('profile-details-status')).toHaveTextContent(
      'Enter an email address',
    );
    expect(save).not.toHaveBeenCalled();
    await user.clear(email);
    await user.type(email, 'ana@met.example');
    await user.clear(screen.getByTestId('profile-field-name'));
    await user.type(screen.getByTestId('profile-field-name'), 'Ana Maria');
    await user.clear(screen.getByTestId('profile-field-organisation'));
    await user.type(screen.getByTestId('profile-field-organisation'), 'CMO');
    await user.click(screen.getByTestId('profile-save-details'));
    expect(await screen.findByText('Details saved.')).toBeInTheDocument();
    expect(screen.getByTestId('profile-name')).toBeInTheDocument();
    save.mockResolvedValueOnce({ emailConfirmationSent: true });
    await user.click(screen.getByTestId('profile-save-details'));
    expect(await screen.findByText(/confirm the change of email/)).toBeInTheDocument();
    save.mockRejectedValueOnce(new Error('Email rate limit exceeded'));
    await user.click(screen.getByTestId('profile-save-details'));
    expect(await screen.findByText('Email rate limit exceeded')).toBeInTheDocument();
  });

  it('changes the password with checks, and cancels', async () => {
    const user = userEvent.setup();
    const change = vi.spyOn(account, 'changePassword').mockResolvedValue();
    renderProfile(true);
    await screen.findByTestId('profile-name');
    await user.click(head('profile-security'));
    expect(screen.getByTestId('profile-password-changed')).toHaveTextContent(
      'Last changed 1 Dec 2026',
    );
    expect(screen.getByTestId('profile-other-devices')).toHaveTextContent(
      'not available yet',
    );
    expect(
      within(screen.getByTestId('profile-other-devices')).getByRole('button'),
    ).toBeDisabled();
    await user.click(screen.getByTestId('profile-change-password'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByTestId('profile-change-password'));
    await user.type(screen.getByTestId('profile-new-password'), 'abc');
    await user.type(screen.getByTestId('profile-confirm-password'), 'abc');
    await user.click(screen.getByTestId('profile-save-password'));
    expect(screen.getByTestId('profile-password-status')).toHaveTextContent(
      'at least 6',
    );
    await user.type(screen.getByTestId('profile-new-password'), 'defgh');
    await user.type(screen.getByTestId('profile-confirm-password'), 'defgh');
    change.mockRejectedValueOnce(new Error('Password is too weak'));
    await user.click(screen.getByTestId('profile-save-password'));
    expect(await screen.findByText('Password is too weak')).toBeInTheDocument();
    await user.click(screen.getByTestId('profile-save-password'));
    expect(await screen.findByText('Changed just now')).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith('abcdefgh');
  });

  it('shows a password never changed here and no sign-in time', async () => {
    const user = userEvent.setup();
    vi.mocked(account.loadAccountDetails).mockResolvedValue({
      ...details,
      passwordChangedAt: null,
      lastSignInAt: null,
      organisation: '',
      name: '',
    });
    renderProfile(true);
    await screen.findByTestId('profile-name');
    expect(screen.getByTestId('profile-name')).toHaveTextContent('ana@met.example');
    await user.click(head('profile-security'));
    expect(screen.getByTestId('profile-password-changed')).toHaveTextContent(
      'Not changed in this app yet',
    );
  });

  it('signs out here and everywhere', async () => {
    const user = userEvent.setup();
    const signOut = vi.spyOn(logout, 'signOutWithScope').mockResolvedValue(true);
    renderProfile(true);
    await screen.findByTestId('profile-name');
    await user.click(screen.getByTestId('profile-sign-out'));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalledTimes(1));
    expect(signOut).toHaveBeenCalledWith('local');
    await user.click(head('profile-security'));
    await user.click(screen.getByTestId('profile-sign-out-everywhere'));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith('global'));
  });

  it('deletes the account after confirming, or reports why not', async () => {
    const user = userEvent.setup();
    vi.spyOn(logout, 'signOutWithScope').mockResolvedValue(true);
    const del = vi
      .spyOn(account, 'deleteAccount')
      .mockRejectedValueOnce(
        new Error(
          'Your account could not be deleted. Nothing was removed. Try again later.',
        ),
      );
    renderProfile(true);
    await screen.findByTestId('profile-name');
    await user.click(head('profile-data'));
    await user.click(screen.getByTestId('profile-delete-account'));
    expect(await screen.findByTestId('profile-delete-dialog')).toHaveAccessibleName(
      'Delete your account?',
    );
    await user.click(screen.getByTestId('profile-delete-dialog-confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was removed');
    expect(onSignedOut).not.toHaveBeenCalled();
    del.mockResolvedValueOnce({ deletedWorkSessions: 2 });
    await user.click(screen.getByTestId('profile-delete-account'));
    await user.click(await screen.findByTestId('profile-delete-dialog-confirm'));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
    expect(del).toHaveBeenLastCalledWith('tok', expect.any(String));
  });

  it('opens linked settings', async () => {
    const user = userEvent.setup();
    renderProfile(true);
    await screen.findByTestId('profile-name');
    await user.click(screen.getByTestId('workbench-open-preferences'));
    await user.click(screen.getByTestId('profile-open-wis2'));
    await user.click(screen.getByTestId('profile-open-privacy'));
    expect(onNavigate.mock.calls.map((call) => call[0])).toEqual([
      'preferences',
      'wis2',
      'privacy',
    ]);
  });
});
