/**
 * App shell: side menu, page content, and the shared page footer.
 * The page is a container; `styles/shell.css` holds the width rules.
 * [Corpus: fr FR-082] [Corpus: ui-style §Side menu §Page footer]
 * [Corpus: tech-spec TR-U04]
 */

import { useState, type ReactNode } from 'react';

import { OperatorFooter } from './OperatorFooter';
import { SideNav } from './SideNav';
import { SHELL_FULL_PAGE_VIEWS } from '@/utils/shellNav';
import type { SideNavToolsProps } from './SideNavTools';
import { SiteTermsDialog } from './SiteTermsDialog';

/**
 * Props for {@link AppShell}.
 * @example
 * const _ = true;
 */
export interface AppShellProps extends SideNavToolsProps {
  /** Page content. */
  children: ReactNode;
}

/**
 * Side menu beside the page, with the one shared footer below every page.
 * Breakdown has its own header bar and no side menu.
 *
 * @param props.activeView - Page that is open
 * @param props.onNavigate - Open a page without a reload
 * @param props.isGuest - No account is signed in
 * @param props.userEmail - Email of the signed-in operator
 * @param props.onLogout - Clear the app session after sign-out
 * @param props.children - Page content
 * @example
 * const _ = true;
 */
export function AppShell({ children, ...nav }: AppShellProps) {
  const [termsOpen, setTermsOpen] = useState(false);
  const isFull = SHELL_FULL_PAGE_VIEWS.has(nav.activeView);

  return (
    <div className="shell-page" data-testid="app-shell">
      {isFull ? null : (
        <div className="shell-navwrap">
          <SideNav {...nav} />
        </div>
      )}
      <div className={isFull ? 'shell-main shell-main--full' : 'shell-main'}>
        <div className="shell-content">{children}</div>
        <OperatorFooter
          onOpenPrivacy={() => nav.onNavigate('privacy')}
          onOpenTerms={() => setTermsOpen(true)}
        />
      </div>
      <SiteTermsDialog isOpen={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}
