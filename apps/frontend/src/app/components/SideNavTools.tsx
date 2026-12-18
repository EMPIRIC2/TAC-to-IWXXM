/**
 * Side menu tools block: Sign in or the account card, Help, Profile, and
 * the Dark theme switch. Help opens the help checklist until Help has a
 * page of its own.
 * [Corpus: ui-style §Side menu] [Corpus: product §F21 §F31]
 */

import { useState } from 'react';
import { CircleHelp, User } from 'lucide-react';

import type { AppView } from '@/utils/appRoutes';
import {
  SHELL_HELP_LABEL,
  SHELL_NAV_LABELS,
  SHELL_OPEN_HELP_LABEL,
  SHELL_OPEN_PROFILE_LABEL,
  SHELL_PROFILE_AREA_VIEWS,
  SHELL_SIGN_IN_LABEL,
  SHELL_SIGN_OUT_LABEL,
  SHELL_SIGN_OUT_SCOPES,
  SHELL_SIGNED_IN_NOTE,
} from '@/utils/shellNav';
import { signOutWithScope } from '@/utils/supabase/logout';
import { ShellLink } from './ShellLink';
import { ThemeToggle } from './ThemeToggle';

/**
 * Props for {@link SideNavTools}.
 * @example
 * const _ = true;
 */
export interface SideNavToolsProps {
  /** Page that is open. */
  activeView: AppView;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
  /** No account is signed in. */
  isGuest: boolean;
  /** Email of the signed-in operator. */
  userEmail: string;
  /** Clear the app session after sign-out. */
  onLogout: () => void | Promise<void>;
  /** Open the help checklist. */
  onOpenHelp: () => void;
}

const TOOL_LINK_CLASS =
  'inline-flex min-h-control flex-1 items-center justify-center gap-[0.429rem] border text-nav no-underline';

const TOOL_IDLE_CLASS = 'border-rule bg-card text-secondary-text';

/**
 * Account card for a signed-in operator: initials, email, and Sign out
 * with a choice of this device, all devices, or other devices.
 */
function AccountCard({
  userEmail,
  onNavigate,
  onLogout,
}: Pick<SideNavToolsProps, 'userEmail' | 'onNavigate' | 'onLogout'>) {
  const [menuOpen, setMenuOpen] = useState(false);

  const signOut = async (scope: (typeof SHELL_SIGN_OUT_SCOPES)[number]['scope']) => {
    if (await signOutWithScope(scope)) {
      setMenuOpen(false);
      setTimeout(() => {
        void onLogout();
      }, 500);
    }
  };

  return (
    <div
      className="relative flex min-h-control items-center gap-[0.714rem] border border-rule px-[0.571rem] py-[0.429rem]"
      data-testid="shell-account-card"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-[2.143rem] shrink-0 items-center justify-center bg-selected text-control font-semibold text-card"
      >
        {userEmail.slice(0, 2).toUpperCase()}
      </span>
      <ShellLink
        view="profile"
        onNavigate={onNavigate}
        aria-label={SHELL_OPEN_PROFILE_LABEL}
        className="min-w-0 flex-1 text-foreground no-underline"
      >
        <span className="block truncate font-semibold">{userEmail}</span>
        <span className="block text-sm text-muted-foreground">
          {SHELL_SIGNED_IN_NOTE}
        </span>
      </ShellLink>
      <button
        type="button"
        className="cursor-pointer text-sm font-normal text-link underline underline-offset-2"
        aria-expanded={menuOpen}
        data-testid="logout-button"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {SHELL_SIGN_OUT_LABEL}
      </button>
      {menuOpen ? (
        <div className="absolute inset-x-0 top-full z-10 mt-1 border border-border bg-card shadow-md">
          {SHELL_SIGN_OUT_SCOPES.map((item) => (
            <button
              key={item.scope}
              type="button"
              aria-label={item.aria}
              className="block min-h-control w-full cursor-pointer px-[0.857rem] py-[0.429rem] text-left text-base text-foreground hover:bg-muted"
              onClick={() => void signOut(item.scope)}
            >
              <span className="block font-medium">{item.label}</span>
              <span className="block text-sm font-normal text-muted-foreground">
                {item.hint}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Tools block of the side menu.
 *
 * @param props.activeView - Page that is open
 * @param props.onNavigate - Open a page without a reload
 * @param props.isGuest - No account is signed in
 * @param props.userEmail - Email of the signed-in operator
 * @param props.onLogout - Clear the app session after sign-out
 * @param props.onOpenHelp - Open the help checklist
 * @example
 * const _ = true;
 */
export function SideNavTools(props: SideNavToolsProps) {
  const { activeView, onNavigate } = props;
  const profileSelected = SHELL_PROFILE_AREA_VIEWS.has(activeView);
  return (
    <div className="shell-nav__tools" data-testid="shell-nav-tools">
      {props.isGuest ? (
        <ShellLink
          view="login"
          onNavigate={onNavigate}
          data-testid="sign-in-button"
          className="flex min-h-control items-center justify-center border border-primary bg-primary text-control font-semibold tracking-[0.06em] text-card uppercase no-underline"
        >
          {SHELL_SIGN_IN_LABEL}
        </ShellLink>
      ) : (
        <AccountCard
          userEmail={props.userEmail}
          onNavigate={onNavigate}
          onLogout={props.onLogout}
        />
      )}
      <div className="flex gap-[0.429rem]">
        <button
          type="button"
          aria-label={SHELL_OPEN_HELP_LABEL}
          data-testid="convert-help-open"
          className={`${TOOL_LINK_CLASS} cursor-pointer font-normal ${TOOL_IDLE_CLASS}`}
          onClick={props.onOpenHelp}
        >
          <CircleHelp className="size-4" aria-hidden="true" />
          {SHELL_HELP_LABEL}
        </button>
        <ShellLink
          view="profile"
          onNavigate={onNavigate}
          aria-current={activeView === 'profile' ? 'page' : undefined}
          data-testid="shell-tool-profile"
          data-selected={profileSelected ? 'true' : 'false'}
          className={`${TOOL_LINK_CLASS} ${
            profileSelected ? 'border-selected bg-selected text-card' : TOOL_IDLE_CLASS
          }`}
        >
          <User className="size-4" aria-hidden="true" />
          {SHELL_NAV_LABELS.profile}
        </ShellLink>
      </div>
      <ThemeToggle />
    </div>
  );
}
