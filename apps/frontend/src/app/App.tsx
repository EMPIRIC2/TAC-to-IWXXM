import { useState, useEffect, useCallback } from 'react';
import { ConvertPage, type ConvertTarget } from './components/convert/ConvertPage';
import { HistoryPage } from './components/history/HistoryPage';
import { ResultsPage } from './components/results/ResultsPage';
import { RulesCatalogPage } from './components/RulesCatalogPage';
import { CodeNameDictionaryPage } from './components/CodeNameDictionaryPage';
import { Annex3GlossaryPage } from './components/Annex3GlossaryPage';
import { GlossaryScope } from './components/glossary/GlossaryScope';
import { PreferencesPage } from './components/PreferencesPage';
import { NotFoundPage } from './components/NotFoundPage';
import { AppShell } from './components/AppShell';
import { ShellPlaceholderPages } from './components/PlaceholderPage';
import { HelpPage } from './components/HelpPage';
import { PrivacyPage } from './components/PrivacyPage';
import { ProfilePage } from './components/ProfilePage';
import { LiveFeedPage } from './components/beta/feed/LiveFeedPage';
import { LiveMapPage } from './components/beta/map/LiveMapPage';
import { StationHealthBetaPage } from './components/beta/health/StationHealthBetaPage';
import { DisseminationPage } from './components/beta/dissem/DisseminationPage';
import { Wis2SetupPage } from './components/beta/wis2/Wis2SetupPage';
import type { LivePlace } from '@/utils/liveMap';
import { Login } from './components/auth/Login';
import { Register } from './components/auth/Register';
import { EmailVerification } from './components/auth/EmailVerification';
import { AuthCallback } from './components/auth/AuthCallback';
import { PasswordReset } from './components/auth/PasswordReset';
import { Toaster } from './components/ui/sonner';
import { toast } from 'sonner';
import { ThemeProvider } from './components/ThemeProvider';
import { getAccessToken, isLoggedIn, logout } from '@/utils/authService';
import { autoUploadEligibleLocalDrafts } from '@/utils/autoUploadLocalDrafts';
import { endExpiredSessionOnlySignIn } from '@/utils/keepSignedIn';
import { dropUnknownStoredTheme } from '@/utils/storedTheme';

import { requireApiBaseUrl } from '@/utils/apiBase';
import type { WorkSession } from '@metar/shared';
import { migrateGuestSessionStorageToIndexedDb } from '@/utils/localWorkSessionStore';
import { resetWorkStore } from '@/utils/workStore';
import { useAppRoute } from '@/hooks/useAppRoute';
import type { AppView } from '@/utils/appRoutes';
import { readStationFromUrl } from '@/utils/stationHealthUrl';

/**
 * Validate required environment variables on app load.
 * F31 — public convert + optional Auth; API base still required.
 */
function validateApiEnv() {
  try {
    requireApiBaseUrl();
    return true;
  } catch {
    const errorMsg =
      '❌ Missing API base URL (/config.json or VITE_API_BASE_URL). Check runtime config.';
    console.error(errorMsg);
    toast.error(errorMsg);
    return false;
  }
}

/**
 * Operator shell — boots to the public converter (guest). Optional Supabase Auth
 * login is available for long-term server sessions (F31 / F21 Amended).
 */
function App() {
  // Before anything reads storage: a sign-in that was to end with the
  // browser session goes, and so does a stored theme that is not a theme.
  useState(() => {
    endExpiredSessionOnlySignIn();
    dropUnknownStoredTheme();
  });
  const initiallyLoggedIn = isLoggedIn();
  const [currentView, setCurrentView] = useAppRoute();
  const [catalogFocusCode, setCatalogFocusCode] = useState<string | null>(null);
  const [catalogFocusFamily, setCatalogFocusFamily] = useState<'lint' | 'iwxxm' | null>(
    null,
  );
  const [glossaryFocusTermId, setGlossaryFocusTermId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(initiallyLoggedIn);
  const [accessToken, setAccessToken] = useState(() =>
    initiallyLoggedIn ? getAccessToken() || '' : '',
  );
  /** TAC handed off from Live map / Map Send or History → Convert. */
  const [pendingMapTac, setPendingMapTac] = useState<string | null>(null);
  /** The pending report came from Live feed: convert it and open Results. */
  const [pendingOpensResults, setPendingOpensResults] = useState(false);

  useEffect(() => {
    validateApiEnv();
    void migrateGuestSessionStorageToIndexedDb().catch(() => undefined);
  }, []);

  const runPostLoginHydration = useCallback(async (token: string) => {
    try {
      const result = await autoUploadEligibleLocalDrafts(token);
      if (result.uploaded > 0) {
        toast.success(
          `Uploaded ${result.uploaded} local draft${result.uploaded === 1 ? '' : 's'} to your account`,
        );
      }
      if (result.errors.length > 0) {
        toast.error(
          `Could not upload ${result.errors.length} local draft${result.errors.length === 1 ? '' : 's'}`,
        );
      }
    } catch (error) {
      console.error('[App] auto-upload on login failed:', error);
      toast.error('Failed to upload local drafts after sign-in');
    }
  }, []);

  const handleLogin = (
    email: string,
    needsVerification: boolean,
    token?: string,
    _adminStatus?: boolean,
  ) => {
    setUserEmail(email);
    const jwt = token || getAccessToken() || '';
    setAccessToken(jwt);

    if (needsVerification) {
      setCurrentView('verify');
    } else {
      setIsAuthenticated(true);
      setCurrentView('converter');
      if (jwt) {
        void runPostLoginHydration(jwt);
      }
    }
  };

  const handleRegister = (email: string) => {
    setUserEmail(email);
    setCurrentView('verify');
  };

  const handleVerified = (token?: string, _adminStatus?: boolean) => {
    const jwt = token || getAccessToken() || '';
    setIsAuthenticated(true);
    setAccessToken(jwt);
    setCurrentView('converter');
    if (jwt) {
      void runPostLoginHydration(jwt);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout error:', error);
    }

    setIsAuthenticated(false);
    setUserEmail('');
    setAccessToken('');
    resetWorkStore();
    setCurrentView('converter');
  };

  const handleSwitchToConverter = () => {
    setCurrentView('converter');
  };

  const handleOpenGlossaryEntry = useCallback(
    (entryId: string) => {
      setGlossaryFocusTermId(entryId);
      setCurrentView('glossary');
    },
    [setCurrentView],
  );

  const [mapFocusStation, setMapFocusStation] = useState(() =>
    currentView === 'visuals' ? readStationFromUrl() : '',
  );
  const handleMapOpenPlace = (place: LivePlace) => {
    const tac = place.reports[0]?.tac?.trim() ?? '';
    if (!tac) {
      return;
    }
    setPendingMapTac(tac);
    setPendingOpensResults(false);
    setCurrentView('converter');
  };

  const handleLoadWorkSession = (session: WorkSession) => {
    setPendingMapTac(session.manual_tac);
    setPendingOpensResults(false);
    setCurrentView('converter');
  };

  const handleOpenRule = (code: string) => {
    setCatalogFocusCode(code);
    setCatalogFocusFamily(null);
    setCurrentView('catalog');
  };

  const handleConvertTarget = (target: ConvertTarget) => {
    setCurrentView(target);
  };

  const isGuest = !isAuthenticated;
  /** Every page except the auth callback renders inside the shell. */
  const showShell = currentView !== 'callback';
  const openView = (view: AppView) => setCurrentView(view);
  /** Beta pages open other pages, some with a query such as `?station=TTPP`. */
  const openBetaView = (view: AppView, search?: string) => {
    if (view === 'visuals') {
      setMapFocusStation(
        new URLSearchParams(search ?? '').get('station')?.toUpperCase() ?? '',
      );
    }
    setCurrentView(view, search);
  };
  const betaToken = isAuthenticated ? accessToken : undefined;
  /** Live feed hands a report to Convert, then shows Results. */
  const handleOpenInResults = (tac: string) => {
    setPendingMapTac(tac);
    setPendingOpensResults(true);
    setCurrentView('converter');
  };

  const pages = (
    <>
      {currentView === 'login' && (
        <Login
          onLogin={handleLogin}
          onSwitchToRegister={() => setCurrentView('register')}
          onForgotPassword={() => setCurrentView('reset')}
          onOpenPrivacy={() => setCurrentView('privacy')}
        />
      )}

      {currentView === 'register' && (
        <Register
          onRegister={handleRegister}
          onSwitchToLogin={() => setCurrentView('login')}
        />
      )}

      {currentView === 'reset' && (
        <PasswordReset onBackToLogin={() => setCurrentView('login')} />
      )}

      {currentView === 'verify' && (
        <EmailVerification
          email={userEmail}
          onVerified={handleVerified}
          onBackToLogin={() => setCurrentView('login')}
        />
      )}

      {currentView === 'converter' && (
        <ConvertPage
          accessToken={isAuthenticated ? accessToken : undefined}
          isGuest={isGuest}
          onRequestLogin={() => setCurrentView('login')}
          onOpenRule={handleOpenRule}
          onNavigate={handleConvertTarget}
          pendingTac={pendingMapTac}
          onPendingTacConsumed={() => setPendingMapTac(null)}
          pendingOpensResults={pendingOpensResults}
        />
      )}

      {currentView === 'results' && (
        <ResultsPage
          accessToken={isAuthenticated ? accessToken : undefined}
          onEditInConvert={handleSwitchToConverter}
          onSend={() => setCurrentView('dissemination')}
          onOpenRule={handleOpenRule}
        />
      )}

      {currentView === 'visuals' && (
        <LiveMapPage
          onNavigate={openBetaView}
          onOpenPlace={handleMapOpenPlace}
          focusStation={mapFocusStation}
        />
      )}

      {currentView === 'history' && (
        <HistoryPage
          accessToken={isAuthenticated ? accessToken : undefined}
          onRequestLogin={() => setCurrentView('login')}
          onOpenSession={handleLoadWorkSession}
          onNewConversion={handleSwitchToConverter}
          onOpenRule={handleOpenRule}
        />
      )}

      {currentView === 'catalog' && (
        <RulesCatalogPage
          onNavigate={openView}
          focusCode={catalogFocusCode ?? undefined}
          initialFamily={catalogFocusFamily ?? undefined}
          accessToken={isAuthenticated ? accessToken : undefined}
          onFocusHandled={() => {
            setCatalogFocusCode(null);
            setCatalogFocusFamily(null);
          }}
        />
      )}

      {currentView === 'dictionary' && <CodeNameDictionaryPage onNavigate={openView} />}

      {currentView === 'glossary' && (
        <Annex3GlossaryPage
          focusTermId={glossaryFocusTermId}
          onFocusHandled={() => setGlossaryFocusTermId(null)}
        />
      )}

      {currentView === 'stations' && (
        <StationHealthBetaPage onNavigate={openBetaView} accessToken={betaToken} />
      )}

      {currentView === 'preferences' && (
        <PreferencesPage
          onNavigate={openView}
          signedIn={isAuthenticated}
          accessToken={isAuthenticated ? accessToken : undefined}
          onOpenCatalog={(family) => {
            setCatalogFocusFamily(
              family === 'lint' || family === 'iwxxm' ? family : null,
            );
            setCatalogFocusCode(null);
            setCurrentView('catalog');
          }}
        />
      )}

      {currentView === 'feed' && (
        <LiveFeedPage onNavigate={openBetaView} onOpenResults={handleOpenInResults} />
      )}

      {currentView === 'dissemination' && (
        <DisseminationPage onNavigate={openBetaView} accessToken={betaToken} />
      )}

      {currentView === 'wis2' && (
        <Wis2SetupPage onNavigate={openBetaView} accessToken={betaToken} />
      )}

      {currentView === 'notFound' && (
        <NotFoundPage onOpenConvert={handleSwitchToConverter} />
      )}

      {currentView === 'callback' && (
        <AuthCallback
          onLogin={handleLogin}
          onRegister={handleRegister}
          onVerified={handleVerified}
        />
      )}

      {currentView === 'help' && <HelpPage onNavigate={openView} />}

      {currentView === 'privacy' && <PrivacyPage onNavigate={openView} />}

      {currentView === 'profile' && (
        <ProfilePage
          onNavigate={openView}
          isGuest={isGuest}
          userEmail={userEmail}
          accessToken={isAuthenticated ? accessToken : undefined}
          onSignedOut={handleLogout}
        />
      )}

      <ShellPlaceholderPages view={currentView} />
    </>
  );

  return (
    <ThemeProvider>
      <GlossaryScope openGlossaryEntry={handleOpenGlossaryEntry}>
        {showShell ? (
          <AppShell
            activeView={currentView}
            onNavigate={openView}
            isGuest={isGuest}
            userEmail={userEmail || 'Operator'}
            onLogout={handleLogout}
          >
            {pages}
          </AppShell>
        ) : (
          pages
        )}
        <Toaster />
      </GlossaryScope>
    </ThemeProvider>
  );
}

export default App;
