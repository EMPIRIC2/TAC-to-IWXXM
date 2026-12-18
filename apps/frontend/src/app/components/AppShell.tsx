/**
 * App shell: side menu, page content, and the shared page footer.
 * The page is a container; `styles/shell.css` holds the width rules.
 * [Corpus: fr FR-082] [Corpus: ui-style §Side menu §Page footer]
 * [Corpus: tech-spec TR-U04]
 */

import { useState, type ReactNode } from 'react';

import { PAGE_TITLE } from '@/utils/resultCard';
import { OperatorFooter } from './OperatorFooter';
import { PrivacySettingsDialog } from './PrivacySettingsDialog';
import { SideNav } from './SideNav';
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
 * Side menu beside the page. Convert renders its own footer, so the shell
 * adds the footer on every other page.
 *
 * @param props.activeView - Page that is open
 * @param props.onNavigate - Open a page without a reload
 * @param props.isGuest - No account is signed in
 * @param props.userEmail - Email of the signed-in operator
 * @param props.onLogout - Clear the app session after sign-out
 * @param props.onOpenHelp - Open the help checklist
 * @param props.children - Page content
 * @example
 * const _ = true;
 */
export function AppShell({ children, ...nav }: AppShellProps) {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  return (
    <div className="shell-page" data-testid="app-shell">
      <div className="shell-navwrap">
        <SideNav {...nav} />
      </div>
      <div className="shell-main">
        {/* Convert has no heading of its own until it is rebuilt. */}
        {nav.activeView === 'converter' ? (
          <h1 className="sr-only">{PAGE_TITLE}</h1>
        ) : null}
        <div className="shell-content">{children}</div>
        {nav.activeView === 'converter' ? null : (
          <OperatorFooter
            onOpenPrivacy={() => setPrivacyOpen(true)}
            onOpenTerms={() => setTermsOpen(true)}
          />
        )}
      </div>
      <PrivacySettingsDialog
        isOpen={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
      />
      <SiteTermsDialog isOpen={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}
