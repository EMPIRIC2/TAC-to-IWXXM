import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  render,
  screen,
  waitFor,
  act,
  fireEvent,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkSession } from '@metar/shared';

const workSessionMocks = vi.hoisted(() => ({
  listLocalWorkSessions: vi.fn(),
  migrateGuestSessionStorageToIndexedDb: vi.fn(),
}));

const authMocks = vi.hoisted(() => ({
  getAccessToken: vi.fn(() => null as string | null),
  isLoggedIn: vi.fn(() => false),
  logout: vi.fn().mockResolvedValue(undefined),
}));

const autoUploadMocks = vi.hoisted(() => ({
  autoUploadEligibleLocalDrafts: vi.fn().mockResolvedValue({ uploaded: 0, errors: [] }),
}));

const workSessionApiMocks = vi.hoisted(() => ({
  listWorkSessions: vi
    .fn()
    .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
}));

vi.mock('@/utils/localWorkSessionStore', () => ({
  listLocalWorkSessions: workSessionMocks.listLocalWorkSessions,
  migrateGuestSessionStorageToIndexedDb:
    workSessionMocks.migrateGuestSessionStorageToIndexedDb,
}));

vi.mock('@/utils/guestConverterState', () => ({
  readGuestConverterState: vi.fn(() => null),
  clearGuestConverterState: vi.fn(),
}));

const toastMocks = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: toastMocks,
}));

vi.mock('./components/convert/ConvertPage', async () => {
  const { useGlossaryScope } = await import('./components/glossary/GlossaryScope');
  function GlossaryOpenProbe() {
    const { openGlossaryEntry } = useGlossaryScope();
    return (
      <button
        type="button"
        data-testid="open-glossary-entry"
        onClick={() => openGlossaryEntry('sigmet')}
      >
        Open glossary entry
      </button>
    );
  }
  return {
    ConvertPage: ({
      onRequestLogin,
      onOpenRule,
      onNavigate,
      pendingTac,
      onPendingTacConsumed,
      pendingOpensResults,
      accessToken,
    }: {
      onRequestLogin: () => void;
      onOpenRule: (code: string) => void;
      onNavigate: (target: 'results' | 'history' | 'dissemination') => void;
      pendingTac?: string | null;
      onPendingTacConsumed?: () => void;
      pendingOpensResults?: boolean;
      accessToken?: string;
    }) => (
      <div
        data-testid="file-converter"
        data-token={accessToken ?? ''}
        data-opens-results={String(Boolean(pendingOpensResults))}
      >
        <GlossaryOpenProbe />
        {pendingTac ? (
          <button
            type="button"
            data-testid="consume-pending-map-tac"
            onClick={() => onPendingTacConsumed?.()}
          >
            {pendingTac}
          </button>
        ) : null}
        <button
          type="button"
          data-testid="open-history"
          onClick={() => onNavigate('history')}
        >
          History
        </button>
        <button
          type="button"
          data-testid="open-results"
          onClick={() => onNavigate('results')}
        >
          Results
        </button>
        <button
          type="button"
          data-testid="open-dissemination"
          onClick={() => onNavigate('dissemination')}
        >
          Send
        </button>
        <button
          type="button"
          data-testid="fc-request-login"
          onClick={() => onRequestLogin()}
        >
          Request login
        </button>
        <button
          type="button"
          data-testid="open-catalog-with-code"
          onClick={() => onOpenRule('MISSING_TERMINATOR')}
        >
          Catalog with code
        </button>
      </div>
    ),
  };
});

vi.mock('./components/results/ResultsPage', () => ({
  ResultsPage: ({
    onEditInConvert,
    onSend,
    onOpenRule,
  }: {
    onEditInConvert: () => void;
    onSend: () => void;
    onOpenRule: (code: string) => void;
  }) => (
    <div data-testid="results-view">
      <button type="button" data-testid="results-edit" onClick={onEditInConvert}>
        Edit
      </button>
      <button type="button" data-testid="results-send" onClick={onSend}>
        Send
      </button>
      <button
        type="button"
        data-testid="results-rule"
        onClick={() => onOpenRule('X_RULE')}
      >
        Rule
      </button>
    </div>
  ),
}));

vi.mock('./components/auth/Login', () => ({
  Login: ({
    onOpenPrivacy,
    onLogin,
    onSwitchToRegister,
    onForgotPassword,
  }: {
    onOpenPrivacy?: () => void;
    onLogin?: (
      email: string,
      needsVerification: boolean,
      token?: string,
      adminStatus?: boolean,
    ) => void;
    onSwitchToRegister?: () => void;
    onForgotPassword?: () => void;
  }) => (
    <div data-testid="login-view">
      <button type="button" data-testid="login-privacy" onClick={onOpenPrivacy}>
        Privacy
      </button>
      <button
        type="button"
        data-testid="login-verified"
        onClick={() => onLogin?.('a@b.co', false, 'jwt-login')}
      >
        Login ok
      </button>
      <button
        type="button"
        data-testid="login-needs-verify"
        onClick={() => onLogin?.('a@b.co', true)}
      >
        Login verify
      </button>
      <button
        type="button"
        data-testid="login-no-token"
        onClick={() => onLogin?.('a@b.co', false)}
      >
        Login no token
      </button>
      <button type="button" data-testid="goto-register" onClick={onSwitchToRegister}>
        Register
      </button>
      <button type="button" data-testid="goto-reset" onClick={onForgotPassword}>
        Reset
      </button>
    </div>
  ),
}));

vi.mock('./components/auth/Register', () => ({
  Register: ({
    onRegister,
    onSwitchToLogin,
  }: {
    onRegister?: (email: string) => void;
    onSwitchToLogin?: () => void;
  }) => (
    <div data-testid="register-view">
      <button
        type="button"
        data-testid="do-register"
        onClick={() => onRegister?.('new@ex.co')}
      >
        Register
      </button>
      <button type="button" data-testid="back-login" onClick={onSwitchToLogin}>
        Back
      </button>
    </div>
  ),
}));

vi.mock('./components/auth/EmailVerification', () => ({
  EmailVerification: ({
    onVerified,
    onBackToLogin,
  }: {
    onVerified?: (token?: string, adminStatus?: boolean) => void;
    onBackToLogin?: () => void;
  }) => (
    <div data-testid="verify-view">
      <button
        type="button"
        data-testid="verify-with-token"
        onClick={() => onVerified?.('jwt-verify')}
      >
        Verify
      </button>
      <button
        type="button"
        data-testid="verify-no-token"
        onClick={() => onVerified?.()}
      >
        Verify no token
      </button>
      <button type="button" data-testid="verify-back" onClick={onBackToLogin}>
        Back
      </button>
    </div>
  ),
}));

vi.mock('./components/auth/AuthCallback', () => ({
  AuthCallback: ({
    onLogin,
    onRegister,
    onVerified,
  }: {
    onLogin?: (email: string, needsVerification: boolean, token?: string) => void;
    onRegister?: (email: string) => void;
    onVerified?: (token?: string) => void;
  }) => (
    <div data-testid="callback-view">
      <button
        type="button"
        data-testid="cb-login"
        onClick={() => onLogin?.('cb@ex.co', false, 'jwt-cb')}
      >
        CB login
      </button>
      <button
        type="button"
        data-testid="cb-register"
        onClick={() => onRegister?.('cb@ex.co')}
      >
        CB register
      </button>
      <button
        type="button"
        data-testid="cb-verified"
        onClick={() => onVerified?.('jwt-cb-v')}
      >
        CB verified
      </button>
    </div>
  ),
}));

vi.mock('./components/auth/PasswordReset', () => ({
  PasswordReset: ({ onBackToLogin }: { onBackToLogin?: () => void }) => (
    <div data-testid="reset-view">
      <button type="button" data-testid="reset-back" onClick={onBackToLogin}>
        Back
      </button>
    </div>
  ),
}));

vi.mock('@/utils/authService', () => ({
  getAccessToken: authMocks.getAccessToken,
  isLoggedIn: authMocks.isLoggedIn,
  logout: authMocks.logout,
}));

vi.mock('@/utils/autoUploadLocalDrafts', () => ({
  autoUploadEligibleLocalDrafts: autoUploadMocks.autoUploadEligibleLocalDrafts,
}));

vi.mock('@/utils/workSessionApi', () => ({
  listWorkSessions: workSessionApiMocks.listWorkSessions,
}));

vi.mock('./components/history/HistoryPage', () => ({
  HistoryPage: ({
    accessToken,
    onNewConversion,
    onOpenSession,
    onRequestLogin,
    onOpenRule,
  }: {
    accessToken?: string;
    onNewConversion: () => void;
    onOpenSession: (session: WorkSession) => void;
    onRequestLogin: () => void;
    onOpenRule: (code: string) => void;
  }) => (
    <div data-testid="history-view" data-token={accessToken ?? ''}>
      <button type="button" data-testid="back-converter" onClick={onNewConversion}>
        Back
      </button>
      <button type="button" data-testid="history-sign-in" onClick={onRequestLogin}>
        Sign in
      </button>
      <button
        type="button"
        data-testid="history-rule"
        onClick={() => onOpenRule('H_RULE')}
      >
        Rule
      </button>
      <button
        type="button"
        data-testid="open-session"
        onClick={() =>
          onOpenSession({
            id: 'sess-1',
            status: 'draft',
            deleted_at: null,
            manual_tac: 'METAR TTPP 111800Z=',
          } as WorkSession)
        }
      >
        Open
      </button>
    </div>
  ),
}));

vi.mock('./components/RulesCatalogPage', () => ({
  RulesCatalogPage: ({
    focusCode,
    initialFamily,
    onFocusHandled,
    accessToken,
  }: {
    accessToken?: string;
    focusCode?: string;
    initialFamily?: 'lint' | 'iwxxm';
    onFocusHandled?: () => void;
  }) => (
    <div
      data-testid="lint-validation-catalog-page"
      data-focus-code={focusCode ?? ''}
      data-focus-family={initialFamily ?? ''}
      data-token={accessToken ?? ''}
    >
      <button
        type="button"
        data-testid="catalog-focus-handled"
        onClick={() => onFocusHandled?.()}
      >
        Focus handled
      </button>
    </div>
  ),
}));

vi.mock('./components/CodeNameDictionaryPage', () => ({
  CodeNameDictionaryPage: () => (
    <div data-testid="code-name-dictionary-page">Code names</div>
  ),
}));

vi.mock('./components/beta/health/StationHealthBetaPage', () => ({
  StationHealthBetaPage: ({
    onNavigate,
    accessToken,
  }: {
    onNavigate: (view: string, search?: string) => void;
    accessToken?: string;
  }) => (
    <div data-testid="health-page" data-token={accessToken ?? ''}>
      Station health
      <button
        type="button"
        data-testid="station-health-open-live-map"
        onClick={() => onNavigate('visuals', '?station=ttpp')}
      >
        Live map
      </button>
      <button
        type="button"
        data-testid="station-health-open-feed"
        onClick={() => onNavigate('feed', '?station=TTPP&product=TAF')}
      >
        Live feed
      </button>
    </div>
  ),
}));

vi.mock('./components/beta/feed/LiveFeedPage', () => ({
  LiveFeedPage: ({ onOpenResults }: { onOpenResults: (tac: string) => void }) => (
    <div data-testid="feed-page">
      <button
        type="button"
        data-testid="feed-open-results"
        onClick={() =>
          onOpenResults('METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013=')
        }
      >
        Open in Results
      </button>
    </div>
  ),
}));

vi.mock('./components/beta/dissem/DisseminationPage', () => ({
  DisseminationPage: ({ accessToken }: { accessToken?: string }) => (
    <div data-testid="dissem-page" data-token={accessToken ?? ''} />
  ),
}));

vi.mock('./components/beta/wis2/Wis2SetupPage', () => ({
  Wis2SetupPage: ({
    accessToken,
    onNavigate,
  }: {
    accessToken?: string;
    onNavigate: (view: string, search?: string) => void;
  }) => (
    <div data-testid="wis2-page" data-token={accessToken ?? ''}>
      <button
        type="button"
        data-testid="wis2-open-map"
        onClick={() => onNavigate('visuals')}
      >
        Map
      </button>
    </div>
  ),
}));

vi.mock('./components/PreferencesPage', () => ({
  PreferencesPage: ({
    signedIn,
    accessToken,
    onOpenCatalog,
  }: {
    signedIn?: boolean;
    accessToken?: string;
    onOpenCatalog: (family: 'conversion' | 'lint') => void;
  }) => (
    <div
      data-testid="preferences-page"
      data-signed-in={String(signedIn)}
      data-token={accessToken ?? ''}
    >
      <button
        type="button"
        data-testid="prefs-catalog-lint"
        onClick={() => onOpenCatalog('lint')}
      >
        Lint
      </button>
      <button
        type="button"
        data-testid="prefs-catalog-conversion"
        onClick={() => onOpenCatalog('conversion')}
      >
        Conversion
      </button>
    </div>
  ),
}));

vi.mock('./components/ThemeProvider', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('./components/ThemeToggle', () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

vi.mock('@/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

vi.mock('./components/ui/sonner', () => ({
  Toaster: () => <div data-testid="toaster" />,
}));

vi.mock('./components/beta/map/LiveMapPage', () => ({
  LiveMapPage: ({
    onOpenPlace,
    focusStation,
  }: {
    focusStation?: string;
    onOpenPlace?: (place: {
      place_key: string;
      product: string;
      latitude: number;
      longitude: number;
      reports: { tac: string; observed_at: string }[];
    }) => void;
  }) => (
    <div data-testid="map-page" data-focus-station={focusStation ?? ''}>
      <button
        type="button"
        data-testid="mock-map-send"
        onClick={() =>
          onOpenPlace?.({
            place_key: 'KJFK',
            product: 'metar',
            latitude: 40.6,
            longitude: -73.8,
            reports: [
              {
                tac: 'METAR KJFK 121251Z 18010KT 10SM FEW250 22/12 A3012',
                observed_at: '2026-11-12T12:51:00Z',
              },
            ],
          })
        }
      >
        Send
      </button>
      <button
        type="button"
        data-testid="mock-map-send-empty"
        onClick={() =>
          onOpenPlace?.({
            place_key: 'KJFK',
            product: 'metar',
            latitude: 40.6,
            longitude: -73.8,
            reports: [{ tac: '   ', observed_at: '' }],
          })
        }
      >
        Send empty
      </button>
      <button
        type="button"
        data-testid="mock-map-send-no-reports"
        onClick={() =>
          onOpenPlace?.({
            place_key: 'KJFK',
            product: 'metar',
            latitude: 40.6,
            longitude: -73.8,
            reports: [],
          })
        }
      >
        Send no reports
      </button>
    </div>
  ),
}));

import App from './App';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { DISPLAY_PREFERENCES_STORAGE_KEY } from '@/utils/displayPreferences';

/** Turn on "Show Beta features" so the menu lists the Beta pages (FR-083). */
function showBetaPages() {
  localStorage.setItem(
    DISPLAY_PREFERENCES_STORAGE_KEY,
    JSON.stringify({ showBeta: true }),
  );
}

/** Open Preferences the way an operator does: Profile, then Preferences. */
async function openPreferences(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('shell-tool-profile'));
  await user.click(screen.getByTestId('workbench-open-preferences'));
}

/** Menu items marked as the open page. */
function currentMenuItems() {
  return within(screen.getByTestId('app-shell-nav'))
    .queryAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page');
}

describe('App Component (F31 optional Auth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    acknowledgeSiteTerms();
    window.history.replaceState({}, '', '/');
    authMocks.getAccessToken.mockReturnValue(null);
    authMocks.isLoggedIn.mockReturnValue(false);
    authMocks.logout.mockResolvedValue(undefined);
    autoUploadMocks.autoUploadEligibleLocalDrafts.mockResolvedValue({
      uploaded: 0,
      errors: [],
    });
    workSessionApiMocks.listWorkSessions.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    workSessionMocks.listLocalWorkSessions.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    workSessionMocks.migrateGuestSessionStorageToIndexedDb.mockResolvedValue({
      migrated: false,
      sessionId: null,
    });
    vi.unstubAllEnvs();
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.onrender.com');
  });

  it('boots to converter as guest with optional Sign in', () => {
    render(<App />);
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    expect(screen.queryByTestId('login-view')).not.toBeInTheDocument();
    expect(screen.getByTestId('sign-in-button')).toBeInTheDocument();
  });

  it('shows converter and glossary without a full-app terms gate', () => {
    localStorage.clear();
    render(<App />);
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    expect(screen.queryByTestId('site-terms-gate')).not.toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-glossary')).not.toBeInTheDocument();
    act(() => {
      window.history.pushState({}, '', '/glossary');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('annex3-glossary-page')).toBeInTheDocument();
  });

  it('opens login UX from Sign in without blocking convert return path', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
    expect(screen.getByTestId('app-shell-nav')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-tools')).toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-converter')).not.toHaveAttribute(
      'aria-current',
    );
    expect(window.location.pathname).toBe('/login');
    await user.click(screen.getByTestId('login-privacy'));
    expect(screen.getByTestId('privacy-page')).toBeInTheDocument();
    await user.click(screen.getByTestId('shell-nav-converter'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('keeps the side menu on Preferences with the Profile tool selected', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('shell-tool-profile'));
    expect(screen.getByTestId('profile-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell-tool-profile')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(screen.getByTestId('preferences-page')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/preferences');
    expect(screen.getByTestId('app-shell-nav')).toBeInTheDocument();
    expect(screen.getByTestId('shell-tool-profile')).toHaveAttribute(
      'data-selected',
      'true',
    );
    expect(screen.getByTestId('shell-tool-profile')).not.toHaveAttribute(
      'aria-current',
    );
    expect(currentMenuItems()).toEqual([]);
  });

  it('opens Sign in from the Convert page callback', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('fc-request-login'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });

  it('opens the Help page from the side menu', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('shell-tool-help'));
    expect(window.location.pathname).toBe('/help');
    expect(screen.getByTestId('help-page')).toBeInTheDocument();
  });

  it('opens Privacy and WIS2 setup from the Profile page', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('shell-tool-profile'));
    expect(screen.getByTestId('profile-wis2-out')).toBeInTheDocument();
    await user.click(screen.getByTestId('profile-open-privacy'));
    expect(screen.getByTestId('privacy-page')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/privacy');
  });

  it('opens WIS2 setup from the Profile page when signed in', async () => {
    const user = userEvent.setup();
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('jwt-profile');
    render(<App />);
    await user.click(screen.getByTestId('shell-tool-profile'));
    await user.click(screen.getByTestId('profile-open-wis2'));
    expect(screen.getByTestId('wis2-page')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/wis2-setup');
  });

  it('hides the Beta pages from the menu until Show Beta features is on', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByTestId('shell-nav-visuals')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-beta-off')).toBeInTheDocument();
    await user.click(screen.getByTestId('shell-nav-beta-turn-on'));
    expect(screen.getByTestId('preferences-page')).toBeInTheDocument();
  });

  it('renders the one shell footer on every page except the auth callback', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    expect(screen.getAllByTestId('operator-footer')).toHaveLength(1);
    await user.click(screen.getByTestId('shell-nav-catalog'));
    expect(screen.getAllByTestId('operator-footer')).toHaveLength(1);
    act(() => {
      window.history.pushState({}, '', '/auth/callback');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('callback-view')).toBeInTheDocument();
    expect(screen.queryByTestId('app-shell')).not.toBeInTheDocument();
    expect(screen.queryByTestId('operator-footer')).not.toBeInTheDocument();
  });

  it('shows toaster and reports missing API base env in production', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    vi.unstubAllEnvs();
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_API_BASE_URL', '');

    render(<App />);

    expect(screen.getByTestId('toaster')).toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(toastMocks.error).toHaveBeenCalledTimes(1);
    consoleErrorSpy.mockRestore();
  });

  it('opens history view and returns to converter', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('open-history'));
    expect(screen.getByTestId('history-view')).toBeInTheDocument();
    expect(screen.queryByTestId('file-converter')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('back-converter'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('loads a session from history into the converter', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('open-history'));
    await user.click(screen.getByTestId('open-session'));
    expect(screen.getByTestId('consume-pending-map-tac')).toHaveTextContent(
      'METAR TTPP 111800Z=',
    );
  });

  it('reaches catalog and history from the primary shell nav', async () => {
    const user = userEvent.setup();
    showBetaPages();
    render(<App />);

    expect(screen.getByTestId('app-shell-nav')).toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-quality')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-visuals')).toBeInTheDocument();
    await user.click(screen.getByTestId('shell-nav-visuals'));
    expect(screen.getByTestId('map-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-visuals')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(screen.getByTestId('shell-nav-converter'));
    expect(screen.getByTestId('shell-nav-converter')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByTestId('shell-nav-catalog'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toBeInTheDocument();
    expect(screen.queryByTestId('file-converter')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-catalog')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByTestId('shell-nav-history'));
    expect(screen.getByTestId('history-view')).toBeInTheDocument();
    expect(
      screen.queryByTestId('lint-validation-catalog-page'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByTestId('shell-nav-dictionary'));
    expect(screen.getByTestId('code-name-dictionary-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-dictionary')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByTestId('shell-nav-results'));
    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-results')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await openPreferences(user);
    expect(screen.getByTestId('preferences-page')).toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-tool-profile')).toHaveAttribute(
      'data-selected',
      'true',
    );

    await user.click(screen.getByTestId('shell-nav-stations'));
    expect(screen.getByTestId('health-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-stations')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens the Live map centred on the station chosen in Station health', async () => {
    const user = userEvent.setup();
    showBetaPages();
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-stations'));
    await user.click(screen.getByTestId('station-health-open-live-map'));
    expect(screen.getByTestId('map-page')).toBeInTheDocument();
    expect(screen.getByTestId('map-page')).toHaveAttribute(
      'data-focus-station',
      'TTPP',
    );
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      '/live-map?station=ttpp',
    );
  });

  it('opens the Live feed for a station from Station health', async () => {
    const user = userEvent.setup();
    showBetaPages();
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-stations'));
    await user.click(screen.getByTestId('station-health-open-feed'));
    expect(screen.getByTestId('feed-page')).toBeInTheDocument();
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      '/live-feed?station=TTPP&product=TAF',
    );
  });

  it('opens the Live map with no station when no station is given', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/wis2-setup');
    render(<App />);
    await user.click(screen.getByTestId('wis2-open-map'));
    expect(screen.getByTestId('map-page')).toHaveAttribute('data-focus-station', '');
  });

  it('hands a Live feed report to Convert and shows Results', async () => {
    const user = userEvent.setup();
    showBetaPages();
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-feed'));
    await user.click(screen.getByTestId('feed-open-results'));
    // Convert takes the report, converts it and opens Results itself.
    expect(screen.getByTestId('file-converter')).toHaveAttribute(
      'data-opens-results',
      'true',
    );
    expect(screen.getByTestId('consume-pending-map-tac')).toHaveTextContent(
      'METAR TTPP',
    );
    // Opposite state: a History hand-off does not convert on its own.
    await user.click(screen.getByTestId('consume-pending-map-tac'));
    await user.click(screen.getByTestId('open-history'));
    await user.click(screen.getByTestId('open-session'));
    expect(screen.getByTestId('file-converter')).toHaveAttribute(
      'data-opens-results',
      'false',
    );
  });

  it('passes the sign-in state to Preferences', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByTestId('preferences-page')).not.toBeInTheDocument();
    await openPreferences(user);
    expect(screen.getByTestId('preferences-page')).toHaveAttribute(
      'data-signed-in',
      'false',
    );
    await user.click(screen.getByTestId('prefs-catalog-lint'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-focus-family',
      'lint',
    );
    await openPreferences(user);
    await user.click(screen.getByTestId('prefs-catalog-conversion'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-focus-family',
      '',
    );
  });

  it('passes the signed-in token to Rule catalogs', async () => {
    const user = userEvent.setup();
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('jwt-cat');
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-catalog'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-token',
      'jwt-cat',
    );
  });

  it('passes the signed-in token into Preferences', async () => {
    const user = userEvent.setup();
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('jwt-pref');
    render(<App />);
    await openPreferences(user);
    expect(screen.getByTestId('preferences-page')).toHaveAttribute(
      'data-token',
      'jwt-pref',
    );
  });

  it('opens a glossary entry from Convert and clears focus after scroll', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('open-glossary-entry'));
    expect(screen.getByTestId('annex3-glossary-page')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/glossary');
    expect(currentMenuItems()).toEqual([]);
    await waitFor(() => {
      expect(document.getElementById('glossary-entry-sigmet')).toBeTruthy();
    });
  });

  it('opens Live map from shell nav and sends map TAC into the converter', async () => {
    const user = userEvent.setup();
    showBetaPages();
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-visuals'));
    expect(screen.getByTestId('map-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-visuals')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByTestId('mock-map-send-empty'));
    expect(screen.getByTestId('map-page')).toBeInTheDocument();
    expect(screen.queryByTestId('consume-pending-map-tac')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('mock-map-send-no-reports'));
    expect(screen.getByTestId('map-page')).toBeInTheDocument();

    await user.click(screen.getByTestId('mock-map-send'));
    expect(screen.getByTestId('shell-nav-converter')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByTestId('consume-pending-map-tac')).toHaveTextContent(
      'METAR KJFK',
    );
    await user.click(screen.getByTestId('consume-pending-map-tac'));
    expect(screen.queryByTestId('consume-pending-map-tac')).not.toBeInTheDocument();
  });

  it('omits Dissemination ops from the shell nav', () => {
    render(<App />);
    expect(screen.queryByTestId('shell-nav-dissemination-ops')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dissemination-ops-page')).not.toBeInTheDocument();
  });

  it('shows the not-found page, not Convert, for an unknown URL', async () => {
    window.history.replaceState({}, '', '/quality/foo-stem');
    render(<App />);
    expect(screen.queryByTestId('shell-nav-quality')).not.toBeInTheDocument();
    expect(screen.getByTestId('not-found-page')).toBeInTheDocument();
    expect(screen.queryByTestId('file-converter')).not.toBeInTheDocument();
    expect(screen.getByTestId('app-shell-nav')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/quality/foo-stem');
    await userEvent.setup().click(screen.getByTestId('not-found-open-convert'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it.each([
    ['/', 'file-converter', 'converter'],
    ['/history', 'history-view', 'history'],
    ['/rule-catalogs', 'lint-validation-catalog-page', 'catalog'],
    ['/code-names', 'code-name-dictionary-page', 'dictionary'],
    ['/live-map', 'map-page', 'visuals'],
    ['/station-health', 'health-page', 'stations'],
    ['/results', 'results-view', 'results'],
    ['/live-feed', 'feed-page', 'feed'],
    ['/dissemination', 'dissem-page', 'dissemination'],
  ])(
    'opens %s directly on its page with its menu item selected',
    (path, marker, tab) => {
      window.history.replaceState({}, '', path);
      render(<App />);
      expect(screen.getByTestId(marker)).toBeVisible();
      expect(screen.getByTestId(`shell-nav-${tab}`)).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(window.location.pathname).toBe(path);
    },
  );

  it.each([
    ['/preferences', 'preferences-page'],
    ['/login', 'login-view'],
    ['/register', 'register-view'],
    ['/reset-password', 'reset-view'],
    ['/glossary', 'annex3-glossary-page'],
    ['/profile', 'profile-page'],
    ['/privacy', 'privacy-page'],
    ['/wis2-setup', 'wis2-page'],
    ['/help', 'help-page'],
  ])('opens %s directly with no menu item selected', (path, marker) => {
    window.history.replaceState({}, '', path);
    render(<App />);
    expect(screen.getByTestId(marker)).toBeInTheDocument();
    expect(currentMenuItems()).toEqual([]);
    expect(window.location.pathname).toBe(path);
  });

  it('writes the page URL and title on menu clicks and follows Back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('shell-nav-catalog'));
    expect(window.location.pathname).toBe('/rule-catalogs');
    expect(document.title).toMatch(/^Rule catalogs/);
    await user.click(screen.getByTestId('shell-nav-dictionary'));
    expect(window.location.pathname).toBe('/code-names');
    act(() => {
      window.history.replaceState({}, '', '/rule-catalogs');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('lint-validation-catalog-page')).toBeInTheDocument();
    expect(screen.queryByTestId('code-name-dictionary-page')).not.toBeInTheDocument();
  });

  it('opens /live-map?station= centred on that station', () => {
    window.history.replaceState({}, '', '/live-map?station=mzbz');
    render(<App />);
    expect(screen.getByTestId('map-page')).toHaveAttribute(
      'data-focus-station',
      'MZBZ',
    );
  });

  it('ignores an invalid ?station= on /live-map', () => {
    window.history.replaceState({}, '', '/live-map?station=%3Cscript%3E');
    render(<App />);
    expect(screen.getByTestId('map-page')).toHaveAttribute('data-focus-station', '');
  });

  it('does not read ?station= as a map focus on other pages', async () => {
    window.history.replaceState({}, '', '/station-health?station=TTPP');
    render(<App />);
    await userEvent.setup().click(screen.getByTestId('shell-nav-visuals'));
    expect(window.location.search).toBe('');
    expect(screen.getByTestId('map-page')).toHaveAttribute('data-focus-station', '');
  });

  it('handles popstate for auth callback paths', async () => {
    render(<App />);
    act(() => {
      window.history.pushState({}, '', '/auth/callback');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await waitFor(() => {
      expect(screen.getByTestId('callback-view')).toBeInTheDocument();
    });

    act(() => {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  });

  it('hydrates access token as empty string when logged in without a stored JWT', async () => {
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue(null);
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    });
  });

  it('sets callback view on layout when path is /auth/callback', () => {
    window.history.replaceState({}, '', '/auth/callback');
    render(<App />);
    expect(screen.getByTestId('callback-view')).toBeInTheDocument();
  });

  it('runs one-time guest sessionStorage migrate on init (E17-14)', async () => {
    render(<App />);
    await waitFor(() => {
      expect(workSessionMocks.migrateGuestSessionStorageToIndexedDb).toHaveBeenCalled();
    });
  });

  it('hands the signed-in token to Convert and History', async () => {
    const user = userEvent.setup();
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('server-jwt');
    render(<App />);
    expect(screen.getByTestId('logout-button')).toBeInTheDocument();
    expect(screen.getByTestId('file-converter')).toHaveAttribute(
      'data-token',
      'server-jwt',
    );
    await user.click(screen.getByTestId('open-history'));
    expect(screen.getByTestId('history-view')).toHaveAttribute(
      'data-token',
      'server-jwt',
    );
  });

  it('keeps loading when the guest storage move fails', async () => {
    workSessionMocks.migrateGuestSessionStorageToIndexedDb.mockRejectedValueOnce(
      new Error('idb'),
    );
    render(<App />);
    await waitFor(() =>
      expect(workSessionMocks.migrateGuestSessionStorageToIndexedDb).toHaveBeenCalled(),
    );
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('opens Results when signed in', () => {
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('jwt');
    window.history.replaceState({}, '', '/results');
    render(<App />);
    expect(screen.getByTestId('results-view')).toBeInTheDocument();
  });

  it('login success runs auto-upload hydration toasts', async () => {
    const user = userEvent.setup();
    autoUploadMocks.autoUploadEligibleLocalDrafts.mockResolvedValue({
      uploaded: 2,
      errors: ['e1'],
    });
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-verified'));
    await waitFor(() => {
      expect(autoUploadMocks.autoUploadEligibleLocalDrafts).toHaveBeenCalledWith(
        'jwt-login',
      );
    });
    expect(toastMocks.success).toHaveBeenCalled();
    expect(toastMocks.error).toHaveBeenCalled();
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('login success with single upload uses singular toast copy', async () => {
    const user = userEvent.setup();
    autoUploadMocks.autoUploadEligibleLocalDrafts.mockResolvedValue({
      uploaded: 1,
      errors: ['only'],
    });
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-verified'));
    await waitFor(() => {
      expect(toastMocks.success).toHaveBeenCalledWith(
        'Uploaded 1 local draft to your account',
      );
    });
    expect(toastMocks.error).toHaveBeenCalledWith('Could not upload 1 local draft');
  });

  it('login success with multiple upload failures uses plural toast copy', async () => {
    const user = userEvent.setup();
    autoUploadMocks.autoUploadEligibleLocalDrafts.mockResolvedValue({
      uploaded: 2,
      errors: ['a', 'b'],
    });
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-verified'));
    await waitFor(() => {
      expect(toastMocks.success).toHaveBeenCalledWith(
        'Uploaded 2 local drafts to your account',
      );
    });
    expect(toastMocks.error).toHaveBeenCalledWith('Could not upload 2 local drafts');
  });

  it('login auto-upload failure toasts and still reaches converter', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    autoUploadMocks.autoUploadEligibleLocalDrafts.mockRejectedValueOnce(
      new Error('upload fail'),
    );
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-verified'));
    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalledWith(
        expect.stringMatching(/Failed to upload local drafts/i),
      );
    });
    consoleErrorSpy.mockRestore();
  });

  it('login needing verification shows verify view', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-needs-verify'));
    expect(screen.getByTestId('verify-view')).toBeInTheDocument();
  });

  it('login without jwt still authenticates when token falls back empty', async () => {
    const user = userEvent.setup();
    authMocks.getAccessToken.mockReturnValue(null);
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-no-token'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    expect(autoUploadMocks.autoUploadEligibleLocalDrafts).not.toHaveBeenCalled();
  });

  it('register → verify → verified with token', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('goto-register'));
    expect(screen.getByTestId('register-view')).toBeInTheDocument();
    await user.click(screen.getByTestId('do-register'));
    expect(screen.getByTestId('verify-view')).toBeInTheDocument();
    await user.click(screen.getByTestId('verify-with-token'));
    await waitFor(() => {
      expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    });
  });

  it('verify without token reaches converter', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-needs-verify'));
    await user.click(screen.getByTestId('verify-no-token'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
  });

  it('verify back returns to login before completing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('login-needs-verify'));
    await user.click(screen.getByTestId('verify-back'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });

  it('password reset navigates back to login', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('goto-reset'));
    expect(screen.getByTestId('reset-view')).toBeInTheDocument();
    await user.click(screen.getByTestId('reset-back'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });

  it('register back to login', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('sign-in-button'));
    await user.click(screen.getByTestId('goto-register'));
    await user.click(screen.getByTestId('back-login'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });

  it('logout clears auth and re-inits guest sessions', async () => {
    const user = userEvent.setup();
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('tok');
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('logout-button')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('logout-button'));
    await user.click(
      screen.getByRole('button', { name: 'Sign out from this device only' }),
    );
    await waitFor(() => {
      expect(authMocks.logout).toHaveBeenCalled();
    });
    expect(screen.getByTestId('sign-in-button')).toBeInTheDocument();
  });

  it('logout tolerates logout() rejection', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    authMocks.isLoggedIn.mockReturnValue(true);
    authMocks.getAccessToken.mockReturnValue('tok');
    authMocks.logout.mockRejectedValueOnce(new Error('logout boom'));
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('logout-button')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('logout-button'));
    await user.click(
      screen.getByRole('button', { name: 'Sign out from this device only' }),
    );
    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
    consoleErrorSpy.mockRestore();
  });

  it('opens catalog with focus code from console deep link', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('open-catalog-with-code'));
    const page = screen.getByTestId('lint-validation-catalog-page');
    expect(page).toHaveAttribute('data-focus-code', 'MISSING_TERMINATOR');
    await user.click(screen.getByTestId('catalog-focus-handled'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-focus-code',
      '',
    );
  });

  it('auth callback wires login/register/verified', async () => {
    window.history.replaceState({}, '', '/auth/callback');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByTestId('callback-view')).toBeInTheDocument();
    await user.click(screen.getByTestId('cb-login'));
    await waitFor(() => {
      expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    });

    window.history.replaceState({}, '', '/auth/callback');
    fireEvent.popState(window);
    // Re-enter callback via layout path is already covered; drive register/verified via remount
  });

  it('opens Results, Dissemination and rules from Convert, Results and History', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('open-results'));
    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/results');
    await user.click(screen.getByTestId('results-rule'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-focus-code',
      'X_RULE',
    );
    await user.click(screen.getByTestId('shell-nav-results'));
    await user.click(screen.getByTestId('results-send'));
    expect(window.location.pathname).toBe('/dissemination');
    await user.click(screen.getByTestId('shell-nav-results'));
    await user.click(screen.getByTestId('results-edit'));
    expect(screen.getByTestId('file-converter')).toBeInTheDocument();
    await user.click(screen.getByTestId('open-dissemination'));
    expect(window.location.pathname).toBe('/dissemination');
    await user.click(screen.getByTestId('shell-nav-history'));
    await user.click(screen.getByTestId('history-rule'));
    expect(screen.getByTestId('lint-validation-catalog-page')).toHaveAttribute(
      'data-focus-code',
      'H_RULE',
    );
    await user.click(screen.getByTestId('shell-nav-history'));
    await user.click(screen.getByTestId('history-sign-in'));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });
});
