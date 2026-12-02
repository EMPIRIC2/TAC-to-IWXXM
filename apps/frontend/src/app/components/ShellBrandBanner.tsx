/**
 * Shared TAC to IWXXM brand banner below primary tabs.
 *
 * [Corpus: ui-style UX-2026-12-02-prefs-banner-cog] [Corpus: product F7]
 */

import { useState } from 'react';
import { ChevronDown, CircleHelp, Settings, LogOut } from 'lucide-react';
import { Button } from './ui/button';
import { ThemeToggle } from './ThemeToggle';
import { PAGE_TITLE } from '@/utils/resultCard';
import { shellFrameClass, useLiveConvertLayout } from '@/utils/liveConvertLayout';
import { signOutWithScope } from '@/utils/supabase/logout';

/** Same selected language as AppShellNav primary tabs. */
const PREFS_SELECTED_CLASS =
  'inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-gray-100 dark:text-gray-900 border-transparent hover:bg-gray-900 dark:hover:bg-gray-100';
const PREFS_IDLE_CLASS =
  'bg-transparent dark:bg-transparent dark:text-white focus-visible:ring-primary/40';

/**
 * Props for {@link ShellBrandBanner}.
 * @example
 * const _ = true;
 */
export type ShellBrandBannerProps = {
  /** Preferences page is the active view. */
  preferencesSelected?: boolean;
  /** Navigate to Preferences page when wired. */
  onOpenPreferences?: () => void;
  /** Fallback when Preferences page handler is missing. */
  onOpenPreferencesDialog?: () => void;
  /** Open Help checklist / instructions. */
  onOpenHelp: () => void;
  isGuest: boolean;
  onRequestLogin?: () => void;
  onLogout: () => void | Promise<void>;
};

/**
 * Open Preferences page when wired; otherwise open the legacy dialog.
 */
function openPreferencesOrDialog(props: ShellBrandBannerProps): void {
  if (props.onOpenPreferences) {
    props.onOpenPreferences();
    return;
  }
  props.onOpenPreferencesDialog?.();
}

type LogoutScope = 'global' | 'local' | 'others';

/**
 * Sign in / scoped Logout control for the shared brand banner.
 * @example
 * const _ = true;
 */
function AuthChrome({
  isGuest,
  onRequestLogin,
  onLogout,
}: Pick<ShellBrandBannerProps, 'isGuest' | 'onRequestLogin' | 'onLogout'>) {
  const [isLogoutMenuOpen, setIsLogoutMenuOpen] = useState(false);

  const handleLogoutWithScope = async (scope: LogoutScope) => {
    const success = await signOutWithScope(scope);
    if (success) {
      setIsLogoutMenuOpen(false);
      setTimeout(() => {
        void onLogout();
      }, 500);
    }
  };

  return (
    <div className="relative">
      <Button
        variant={isGuest ? 'default' : 'outline'}
        className={
          isGuest
            ? undefined
            : 'border-gray-300 text-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700'
        }
        aria-label={isGuest ? 'Sign in to save work' : 'Logout options'}
        data-testid={isGuest ? 'sign-in-button' : 'logout-button'}
        onClick={() => {
          if (isGuest) {
            onRequestLogin?.();
            return;
          }
          setIsLogoutMenuOpen((open) => !open);
        }}
      >
        <LogOut className="w-4 h-4 mr-2" aria-hidden="true" />
        {isGuest ? 'Sign in' : 'Logout'}
        {!isGuest && <ChevronDown className="w-4 h-4 ml-1" aria-hidden="true" />}
      </Button>

      {isLogoutMenuOpen && !isGuest && (
        <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md shadow-lg z-10">
          <div className="p-3 space-y-2">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 px-2 py-1">
              Sign out scope:
            </p>
            <button
              type="button"
              onClick={() => void handleLogoutWithScope('local')}
              className="w-full text-left px-3 py-2 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              aria-label="Sign out from this device only"
            >
              <div className="font-medium">This Device</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                Only this session
              </div>
            </button>
            <button
              type="button"
              onClick={() => void handleLogoutWithScope('global')}
              className="w-full text-left px-3 py-2 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              aria-label="Sign out from all devices"
            >
              <div className="font-medium">All Devices</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                Every signed-in session
              </div>
            </button>
            <button
              type="button"
              onClick={() => void handleLogoutWithScope('others')}
              className="w-full text-left px-3 py-2 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              aria-label="Sign out other devices"
            >
              <div className="font-medium">Other Devices</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                Keep this device signed in
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Shared brand banner: title + Help + Preferences + Theme + Sign In/Logout.
 * @example
 * const _ = true;
 */
export function ShellBrandBanner(props: ShellBrandBannerProps) {
  const {
    preferencesSelected = false,
    onOpenPreferences,
    onOpenHelp,
    isGuest,
    onRequestLogin,
    onLogout,
  } = props;
  const { layout } = useLiveConvertLayout();
  const prefsClass = preferencesSelected ? PREFS_SELECTED_CLASS : PREFS_IDLE_CLASS;

  return (
    <header
      className="sticky top-0 z-30 w-full border-b border-gray-300 bg-white py-3 shadow-sm dark:border-gray-600 dark:bg-gray-950"
      data-testid="workbench-top-bar"
    >
      <div
        className={`mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 ${shellFrameClass(layout.span)}`}
      >
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white sm:text-3xl">
          {PAGE_TITLE}
        </h1>
        <div
          className="flex flex-wrap items-center gap-2 sm:gap-3"
          data-testid="workbench-header-actions"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-transparent dark:bg-transparent dark:text-white focus-visible:ring-primary/40"
            aria-label="Open convert help checklist"
            data-testid="convert-help-open"
            onClick={onOpenHelp}
          >
            <CircleHelp className="mr-0 h-4 w-4 sm:mr-2" aria-hidden="true" />
            <span className="hidden sm:inline">Help</span>
          </Button>
          <Button
            type="button"
            onClick={() => openPreferencesOrDialog(props)}
            variant={preferencesSelected ? 'default' : 'outline'}
            size="sm"
            className={prefsClass}
            aria-label={
              onOpenPreferences ? 'Go to Preferences' : 'Open user preferences'
            }
            aria-pressed={preferencesSelected}
            data-testid="workbench-open-preferences"
            data-selected={preferencesSelected ? 'true' : 'false'}
          >
            <Settings className="mr-0 h-4 w-4 sm:mr-2" aria-hidden="true" />
            <span className="hidden sm:inline">Preferences</span>
          </Button>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-gray-600 dark:text-gray-400 sm:inline">
              Theme
            </span>
            <ThemeToggle />
          </div>
          <AuthChrome
            isGuest={isGuest}
            onRequestLogin={onRequestLogin}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
  );
}
