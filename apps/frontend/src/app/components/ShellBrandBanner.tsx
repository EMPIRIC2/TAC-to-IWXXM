/**
 * Shared TAC to IWXXM brand banner below primary tabs.
 *
 * [Corpus: ui-style UX-2026-12-02-prefs-banner-cog] [Corpus: product F7]
 */

import { CircleHelp, Settings, LogOut } from 'lucide-react';
import { Button } from './ui/button';
import { ThemeToggle } from './ThemeToggle';
import { PAGE_TITLE } from '@/utils/resultCard';
import { shellFrameClass, useLiveConvertLayout } from '@/utils/liveConvertLayout';

/** Same selected language as AppShellNav primary tabs. */
const PREFS_SELECTED_CLASS =
  'inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-gray-100 dark:text-gray-900 border-transparent hover:bg-gray-900 dark:hover:bg-gray-100';
const PREFS_IDLE_CLASS =
  'bg-transparent dark:bg-transparent dark:text-white focus-visible:ring-primary/40';

/**
 * Props for {@link ShellBrandBanner}.
 * @example
 * const props: ShellBrandBannerProps = {
 *   onOpenHelp: () => undefined,
 *   isGuest: true,
 *   onLogout: () => undefined,
 * };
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

/**
 * Sign in / Logout control for the shared brand banner.
 * @example
 * <AuthChrome isGuest onLogout={() => undefined} />
 */
function AuthChrome({
  isGuest,
  onRequestLogin,
  onLogout,
}: Pick<ShellBrandBannerProps, 'isGuest' | 'onRequestLogin' | 'onLogout'>) {
  return (
    <Button
      variant={isGuest ? 'default' : 'outline'}
      className={
        isGuest
          ? undefined
          : 'border-gray-300 text-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700'
      }
      aria-label={isGuest ? 'Sign in to save work' : 'Sign out'}
      data-testid={isGuest ? 'sign-in-button' : 'logout-button'}
      onClick={() => {
        if (isGuest) {
          onRequestLogin?.();
          return;
        }
        void onLogout();
      }}
    >
      <LogOut className="w-4 h-4 mr-2" aria-hidden="true" />
      {isGuest ? 'Sign in' : 'Logout'}
    </Button>
  );
}

/**
 * Shared brand banner: title + Help + Preferences + Theme + Sign In/Logout.
 * @example
 * <ShellBrandBanner
 *   onOpenHelp={() => undefined}
 *   isGuest
 *   onLogout={() => undefined}
 * />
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
