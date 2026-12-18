import { useState, useEffect, useRef, useCallback } from 'react';
import { FileConverter } from './components/FileConverter';
import { MyMetarsPage } from './components/MyMetarsPage';
import { LintValidationCatalogPage } from './components/LintValidationCatalogPage';
import { CodeNameDictionaryPage } from './components/CodeNameDictionaryPage';
import { Annex3GlossaryPage } from './components/Annex3GlossaryPage';
import { GlossaryScope } from './components/glossary/GlossaryScope';
import { PreferencesPage } from './components/PreferencesPage';
import { NotFoundPage } from './components/NotFoundPage';
import { AppShell } from './components/AppShell';
import { ShellPlaceholderPages } from './components/PlaceholderPage';
import { LiveFeedPage } from './components/beta/feed/LiveFeedPage';
import { LiveMapPage } from './components/beta/map/LiveMapPage';
import { StationHealthBetaPage } from './components/beta/health/StationHealthBetaPage';
import { DisseminationPage } from './components/beta/dissem/DisseminationPage';
import { Wis2SetupPage } from './components/beta/wis2/Wis2SetupPage';
import { ConvertHelpChecklist } from './components/ConvertHelpChecklist';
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

import { requireApiBaseUrl } from '@/utils/apiBase';
import type { WorkSession } from '@metar/shared';
import {
  listLocalWorkSessions,
  migrateGuestSessionStorageToIndexedDb,
} from '@/utils/localWorkSessionStore';
import { listWorkSessions } from '@/utils/workSessionApi';
import { useAppRoute } from '@/hooks/useAppRoute';
import type { AppView } from '@/utils/appRoutes';
import { isShellPrimaryView } from '@/utils/shellNav';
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
  const [activeWorkSessionId, setActiveWorkSessionId] = useState<string | null>(null);
  const [loadedWorkSession, setLoadedWorkSession] = useState<WorkSession | null>(null);
  /** TAC handed off from Live map / Map Send → Convert. */
  const [pendingMapTac, setPendingMapTac] = useState<string | null>(null);
  const [helpChecklistOpen, setHelpChecklistOpen] = useState(false);
  const sessionInitRef = useRef<string | null>(null);

  useEffect(() => {
    validateApiEnv();
  }, []);

  const initializeWorkSessions = useCallback(async (token?: string | null) => {
    if (sessionInitRef.current === 'done') {
      return;
    }
    sessionInitRef.current = 'done';

    try {
      await migrateGuestSessionStorageToIndexedDb();
      if (token) {
        const response = await listWorkSessions(token, { limit: 20 });
        const activeSession =
          response.items.find(
            (session) => session.status !== 'finished' && session.deleted_at == null,
          ) ?? null;
        if (activeSession) {
          setActiveWorkSessionId(activeSession.id);
          setLoadedWorkSession(activeSession);
        }
        return;
      }

      const response = await listLocalWorkSessions({ limit: 20 });
      const activeSession =
        response.items.find(
          (session) => session.status !== 'finished' && session.deleted_at == null,
        ) ?? null;

      if (activeSession) {
        setActiveWorkSessionId(activeSession.id);
        setLoadedWorkSession(activeSession);
      }
    } catch (error) {
      console.error('[App] work session init failed:', error);
      sessionInitRef.current = null;
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect -- F7.h resume IndexedDB on load */
  useEffect(() => {
    const token = initiallyLoggedIn ? getAccessToken() : null;
    void initializeWorkSessions(token);
  }, [initializeWorkSessions, initiallyLoggedIn]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const runPostLoginHydration = useCallback(
    async (token: string) => {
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
      sessionInitRef.current = null;
      setActiveWorkSessionId(null);
      setLoadedWorkSession(null);
      await initializeWorkSessions(token);
    },
    [initializeWorkSessions],
  );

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
    setActiveWorkSessionId(null);
    setLoadedWorkSession(null);
    sessionInitRef.current = null;
    setCurrentView('converter');
    void initializeWorkSessions(null);
  };

  const handleSwitchToConverter = () => {
    setCurrentView('converter');
  };

  const handleOpenHistory = () => {
    setCurrentView('history');
  };

  const handleOpenPreferences = () => {
    setCurrentView('preferences');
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
    setCurrentView('converter');
  };

  const handleContinueAsGuest = () => {
    setCurrentView('converter');
  };

  const handleLoadWorkSession = (session: WorkSession) => {
    setActiveWorkSessionId(session.id);
    setLoadedWorkSession(session);
    setCurrentView('converter');
  };

  const handleNewMetar = () => {
    setActiveWorkSessionId(null);
    setLoadedWorkSession(null);
  };

  const handleSessionUpdated = (session: WorkSession) => {
    setLoadedWorkSession(session);
    setActiveWorkSessionId(session.id);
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
    setCurrentView('results');
  };

  const pages = (
    <>
      {currentView === 'login' && (
        <Login
          onLogin={handleLogin}
          onSwitchToRegister={() => setCurrentView('register')}
          onForgotPassword={() => setCurrentView('reset')}
          onContinueAsGuest={handleContinueAsGuest}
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

      {isShellPrimaryView(currentView) && (
        <div hidden={currentView !== 'converter'}>
          <FileConverter
            onLogout={handleLogout}
            userEmail={isGuest ? 'Guest' : userEmail || 'Operator'}
            accessToken={isAuthenticated ? accessToken : undefined}
            isGuest={isGuest}
            suppressBrandBanner
            onRequestLogin={() => setCurrentView('login')}
            onOpenHistory={handleOpenHistory}
            onOpenPreferences={handleOpenPreferences}
            onLoadWorkSession={handleLoadWorkSession}
            onNewMetar={handleNewMetar}
            onSessionUpdated={handleSessionUpdated}
            onActiveSessionIdChange={setActiveWorkSessionId}
            activeWorkSessionId={activeWorkSessionId}
            loadedWorkSession={loadedWorkSession}
            pendingMapTac={pendingMapTac}
            onPendingMapTacConsumed={() => setPendingMapTac(null)}
            onOpenCatalog={(family, code) => {
              if (code) {
                setCatalogFocusCode(code);
              } else {
                setCatalogFocusCode(null);
              }
              if (family === 'lint' || family === 'iwxxm') {
                setCatalogFocusFamily(family);
              } else {
                setCatalogFocusFamily(null);
              }
              setCurrentView('catalog');
            }}
          />
        </div>
      )}

      {currentView === 'visuals' && (
        <LiveMapPage
          onNavigate={openBetaView}
          onOpenPlace={handleMapOpenPlace}
          focusStation={mapFocusStation}
        />
      )}

      {currentView === 'history' && (
        <MyMetarsPage
          accessToken={isAuthenticated ? accessToken : undefined}
          userEmail={isAuthenticated ? userEmail || 'Operator' : 'Local history'}
          onBack={handleSwitchToConverter}
          onOpenSession={handleLoadWorkSession}
        />
      )}

      {currentView === 'catalog' && (
        <LintValidationCatalogPage
          focusCode={catalogFocusCode ?? undefined}
          initialFamily={catalogFocusFamily ?? undefined}
          onFocusHandled={() => {
            setCatalogFocusCode(null);
            setCatalogFocusFamily(null);
          }}
        />
      )}

      {currentView === 'dictionary' && <CodeNameDictionaryPage />}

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
          userEmail={isGuest ? 'Guest' : userEmail || 'Operator'}
          onOpenConvert={handleSwitchToConverter}
          onOpenCatalog={(family) => {
            if (family === 'lint' || family === 'iwxxm') {
              setCatalogFocusFamily(family);
            } else {
              setCatalogFocusFamily(null);
            }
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

      <ShellPlaceholderPages
        view={currentView}
        onNavigate={openView}
        onOpenHelp={() => setHelpChecklistOpen(true)}
      />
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
        <ConvertHelpChecklist
          open={helpChecklistOpen}
          onOpenChange={setHelpChecklistOpen}
        />
        <Toaster />
      </GlossaryScope>
    </ThemeProvider>
  );
}

export default App;
