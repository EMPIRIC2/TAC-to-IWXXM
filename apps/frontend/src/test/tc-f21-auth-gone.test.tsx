/**
 * TC-F21-auth-gone (frontend slice) — F21 Amended / EV-031 / F31
 *
 * Public convert remains JWT-free. Optional Auth login UX may exist for
 * long-term storage; App boots to the converter without forcing login.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';
import { GOOD_METAR, installWorkApi } from '@/test/workApiFake';
import { decodeTac } from '@/utils/api';
import { convertReport } from '@/utils/convertFlow';

global.fetch = vi.fn();

vi.mock('@/utils/localWorkSessionStore', () => ({
  listLocalWorkSessions: vi
    .fn()
    .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
  migrateGuestSessionStorageToIndexedDb: vi
    .fn()
    .mockResolvedValue({ migrated: false, sessionId: null }),
}));

vi.mock('@/utils/guestConverterState', () => ({
  readGuestConverterState: vi.fn(() => null),
  clearGuestConverterState: vi.fn(),
}));

vi.mock('@/utils/authService', () => ({
  getAccessToken: vi.fn(() => null),
  isLoggedIn: vi.fn(() => false),
  logout: vi.fn(),
}));

vi.mock('@/utils/autoUploadLocalDrafts', () => ({
  autoUploadEligibleLocalDrafts: vi.fn().mockResolvedValue({ uploaded: 0, errors: [] }),
}));

vi.mock('@/utils/workSessionApi', () => ({
  listWorkSessions: vi
    .fn()
    .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
  Toaster: () => null,
}));

vi.mock('@/app/components/convert/ConvertPage', () => ({
  ConvertPage: () => <div data-testid="file-converter" />,
}));

vi.mock('@/app/components/breakdown/BreakdownPage', () => ({
  BreakdownPage: () => null,
}));

vi.mock('@/app/components/results/ResultsPage', () => ({
  ResultsPage: () => <div data-testid="results-view" />,
}));

vi.mock('@/app/components/history/HistoryPage', () => ({
  HistoryPage: () => <div data-testid="my-metars" />,
}));

vi.mock('@/app/components/auth/Login', () => ({
  Login: ({ onContinueAsGuest }: { onContinueAsGuest?: () => void }) => (
    <div data-testid="login-view">
      <button type="button" onClick={onContinueAsGuest}>
        Continue without signing in
      </button>
    </div>
  ),
}));

vi.mock('@/app/components/auth/Register', () => ({
  Register: () => <div data-testid="register-view" />,
}));

vi.mock('@/app/components/auth/EmailVerification', () => ({
  EmailVerification: () => <div data-testid="verify-view" />,
}));

vi.mock('@/app/components/auth/AuthCallback', () => ({
  AuthCallback: () => <div data-testid="callback-view" />,
}));

vi.mock('@/app/components/auth/PasswordReset', () => ({
  PasswordReset: () => <div data-testid="reset-view" />,
}));

vi.mock('@/app/components/ThemeProvider', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/app/components/ui/sonner', () => ({
  Toaster: () => <div data-testid="toaster" />,
}));

import App from '@/app/App';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import userEvent from '@testing-library/user-event';
import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';

/**
 *
 */
function authHeaderFromFetchCall(): string | undefined {
  const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
  const init = call?.[1] as RequestInit | undefined;
  const headers = init?.headers as Record<string, string> | undefined;
  return headers?.Authorization;
}

describe('TC-F21-auth-gone (frontend, F31 amended)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetWorkbenchTestStorage();
    acknowledgeSiteTerms();
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.onrender.com');
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: vi.fn().mockResolvedValue({
        segments: [],
        residuals: [],
        summary: '',
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('boots directly to converter with optional Sign in (no forced login gate)', () => {
    render(<App />);

    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    expect(screen.queryByTestId('login-view')).not.toBeInTheDocument();
    expect(screen.getByTestId('sign-in-button')).toBeInTheDocument();
  });

  it('opens optional login UX from Sign in and returns to Convert from the menu', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByTestId('sign-in-button'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
    expect(screen.queryByTestId('file-converter')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Convert' }));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('decode, lint and convert omit Authorization even when a token is in storage', async () => {
    localStorage.setItem('access_token', 'stale-jwt');
    const fetchMock = installWorkApi();
    await convertReport(GOOD_METAR, DEFAULT_CONVERT_OPTIONS, {});
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init!.headers).not.toHaveProperty('Authorization');
    }
    vi.unstubAllGlobals();
  });

  it('decodeTac omits Authorization even when a token is in storage', async () => {
    localStorage.setItem('access_token', 'stale-jwt');
    await decodeTac({
      manualText: 'METAR KJFK 121851Z 09014KT 10SM FEW250',
      product: 'METAR',
    });
    expect(authHeaderFromFetchCall()).toBeUndefined();
  });
});
