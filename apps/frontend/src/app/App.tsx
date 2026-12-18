import { useState, useEffect, useCallback } from 'react';
import { ConvertPage, type ConvertTarget } from './components/convert/ConvertPage';
import { HistoryPage } from './components/history/HistoryPage';
import { ResultsPage } from './components/results/ResultsPage';
import { LintValidationCatalogPage } from './components/LintValidationCatalogPage';
import { DecodeVisualsPage } from './components/DecodeVisualsPage';
import { CodeNameDictionaryPage } from './components/CodeNameDictionaryPage';
import { Annex3GlossaryPage } from './components/Annex3GlossaryPage';
import { GlossaryScope } from './components/glossary/GlossaryScope';
import { StationHealthPage } from './components/StationHealthPage';
import { PreferencesPage } from './components/PreferencesPage';
import { NotFoundPage } from './components/NotFoundPage';
import { AppShell } from './components/AppShell';
import { ShellPlaceholderPages } from './components/PlaceholderPage';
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
import { migrateGuestSessionStorageToIndexedDb } from '@/utils/localWorkSessionStore';
import { resetWorkStore } from '@/utils/workStore';
import { useAppRoute } from '@/hooks/useAppRoute';
import type { AppView } from '@/utils/appRoutes';
import { liveMapSearchForStation, readStationFromUrl } from '@/utils/stationHealthUrl';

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
  /** TAC handed off from Live map / Map Send or History → Convert. */
  const [pendingMapTac, setPendingMapTac] = useState<string | null>(null);
  const [helpChecklistOpen, setHelpChecklistOpen] = useState(false);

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
  const handleOpenLiveMapStation = (icao: string) => {
    setMapFocusStation(icao);
    setCurrentView('visuals', liveMapSearchForStation(icao));
  };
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
    setPendingMapTac(session.manual_tac);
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

      {currentView === 'converter' && (
        <ConvertPage
          accessToken={isAuthenticated ? accessToken : undefined}
          isGuest={isGuest}
          onRequestLogin={() => setCurrentView('login')}
          onOpenRule={handleOpenRule}
          onNavigate={handleConvertTarget}
          pendingTac={pendingMapTac}
          onPendingTacConsumed={() => setPendingMapTac(null)}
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
        <DecodeVisualsPage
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
        <StationHealthPage onOpenLiveMap={handleOpenLiveMapStation} />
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
