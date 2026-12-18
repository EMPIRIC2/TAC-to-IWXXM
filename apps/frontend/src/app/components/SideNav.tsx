/**
 * Side menu: menu button and brand, tools block, and the page list.
 *
 * 260px with labels; a 68px icon rail from 641 to 1100px; a top bar with
 * the menu button at 640px and below (`styles/shell.css`). Each item is a
 * link with its own URL. Beta pages show only when "Show Beta features" is
 * on or a Beta page is open.
 * [Corpus: fr FR-082 FR-083 FR-084] [Corpus: ui-style §Side menu]
 * [Corpus: system-spec §Page URLs]
 */

import { useState, useSyncExternalStore } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Code,
  History,
  List,
  ListChecks,
  Map as MapIcon,
  Menu,
  Rss,
  Send,
  type LucideIcon,
} from 'lucide-react';

import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import type { AppView, ShellPrimaryView } from '@/utils/appRoutes';
import { BETA_BADGE_LABEL } from '@/utils/betaFeedback';
import { PAGE_TITLE } from '@/utils/resultCard';
import {
  SHELL_BETA_OFF_NOTE,
  SHELL_BETA_TURN_ON_LABEL,
  SHELL_MENU_BUTTON_LABEL,
  SHELL_NAV_BETA_VIEWS,
  SHELL_NAV_LABELS,
  shellNavItemName,
  visibleShellNavItems,
} from '@/utils/shellNav';
import { ShellLink } from './ShellLink';
import { SideNavTools, type SideNavToolsProps } from './SideNavTools';
import { Badge } from './ui/badge';

/** Widest page that shows the icon rail (container rule in `shell.css`). */
const RAIL_MAX_WIDTH = 1100;
/** Widest page that shows the top bar. */
const TOP_BAR_MAX_WIDTH = 640;

const NAV_ICONS: Partial<Record<ShellPrimaryView, LucideIcon>> = {
  converter: ArrowLeftRight,
  results: ListChecks,
  history: History,
  catalog: List,
  dictionary: Code,
  visuals: MapIcon,
  feed: Rss,
  stations: Activity,
  dissemination: Send,
};

/**
 * Subscribe to window width changes.
 */
function subscribeToResize(onChange: () => void): () => void {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

/**
 * One page link in the menu.
 */
function NavItem(props: {
  view: ShellPrimaryView;
  selected: boolean;
  onNavigate: (view: AppView) => void;
}) {
  const { view, selected } = props;
  const Icon = NAV_ICONS[view] as LucideIcon;
  const name = shellNavItemName(view);
  return (
    <li>
      <ShellLink
        view={view}
        onNavigate={props.onNavigate}
        aria-current={selected ? 'page' : undefined}
        aria-label={name}
        title={name}
        data-testid={`shell-nav-${view}`}
        className={`relative flex min-h-control items-center gap-[0.857rem] px-4 no-underline ${
          selected
            ? 'bg-selected font-semibold text-card'
            : 'font-medium text-secondary-text'
        }`}
      >
        <Icon
          className={`size-4 shrink-0 ${selected ? 'text-card' : 'text-primary'}`}
          aria-hidden="true"
        />
        <span className="shell-nav__label grow">{SHELL_NAV_LABELS[view]}</span>
        {SHELL_NAV_BETA_VIEWS.has(view) ? (
          <>
            <span className="shell-nav__label" data-testid={`shell-nav-${view}-beta`}>
              <Badge variant="beta">{BETA_BADGE_LABEL}</Badge>
            </span>
            <span className="shell-nav__dot" aria-hidden="true" />
          </>
        ) : null}
      </ShellLink>
    </li>
  );
}

/**
 * Side menu of the app shell.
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
export function SideNav(props: SideNavToolsProps) {
  const { activeView } = props;
  const [preferences] = useDisplayPreferences();
  const [toggled, setToggled] = useState(false);
  const width = useSyncExternalStore(subscribeToResize, () => window.innerWidth);
  const wide = width > RAIL_MAX_WIDTH;
  const items = visibleShellNavItems(preferences.showBeta, activeView);
  const betaHidden = !items.some((view) => SHELL_NAV_BETA_VIEWS.has(view));

  const navigate = (view: AppView) => {
    if (width <= TOP_BAR_MAX_WIDTH) {
      setToggled(false);
    }
    props.onNavigate(view);
  };

  return (
    <div
      className={`shell-nav text-base${toggled ? ' is-toggled' : ''}`}
      data-testid="shell-side-nav"
    >
      <div className="shell-nav__hd">
        <button
          type="button"
          aria-expanded={toggled ? !wide : wide}
          aria-controls="sidenav"
          aria-label={SHELL_MENU_BUTTON_LABEL}
          data-testid="shell-nav-menu-button"
          className="inline-flex size-control shrink-0 cursor-pointer items-center justify-center border border-rule bg-card text-secondary-text"
          onClick={() => setToggled((value) => !value)}
        >
          <Menu className="size-[1.286rem]" aria-hidden="true" />
        </button>
        <ShellLink
          view="converter"
          onNavigate={navigate}
          data-testid="shell-nav-brand"
          className="shell-nav__label text-brand leading-[1.2] font-semibold text-foreground no-underline"
        >
          {PAGE_TITLE}
        </ShellLink>
      </div>
      <SideNavTools {...props} onNavigate={navigate} />
      <nav
        className="shell-nav__menu"
        id="sidenav"
        aria-label="Primary"
        data-testid="app-shell-nav"
      >
        <ul className="m-0 flex list-none flex-col gap-[0.143rem] p-0">
          {items.map((view) => (
            <NavItem
              key={view}
              view={view}
              selected={view === activeView}
              onNavigate={navigate}
            />
          ))}
        </ul>
        {betaHidden ? (
          <p
            className="shell-nav__label mt-[0.857rem] border-t border-rule px-4 pt-[0.857rem] text-sm text-muted-foreground"
            data-testid="shell-nav-beta-off"
          >
            {SHELL_BETA_OFF_NOTE}{' '}
            <ShellLink
              view="preferences"
              onNavigate={navigate}
              data-testid="shell-nav-beta-turn-on"
            >
              {SHELL_BETA_TURN_ON_LABEL}
            </ShellLink>
          </p>
        ) : null}
      </nav>
    </div>
  );
}
