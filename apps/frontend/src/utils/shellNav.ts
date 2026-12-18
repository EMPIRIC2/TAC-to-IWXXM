/**
 * Side menu contents and shell copy.
 *
 * Menu order: Convert, Results, History, Rule catalogs, Code names, then the
 * Beta pages Live map, Live feed, Station health, Dissemination. Beta pages
 * stay out of the menu until "Show Beta features" is on, except the Beta
 * page that is open. Glossary has a URL but no menu item.
 * [Corpus: fr FR-082 FR-083 FR-084] [Corpus: ui-style §Side menu]
 */

import type { AppView, ShellPrimaryView } from './appRoutes';
import { DECODE_VISUALS_TITLE } from './decodeVisualsCopy';

/** Page names shown in the menu, the tools block, and page headings. */
export const SHELL_NAV_LABELS: Record<ShellPrimaryView, string> = {
  converter: 'Convert',
  results: 'Results',
  history: 'History',
  catalog: 'Rule catalogs',
  dictionary: 'Code names',
  glossary: 'Glossary',
  visuals: DECODE_VISUALS_TITLE,
  feed: 'Live feed',
  stations: 'Station health',
  dissemination: 'Dissemination',
  preferences: 'Preferences',
  help: 'Help',
  profile: 'Profile',
  privacy: 'Privacy',
  wis2: 'WIS2 setup',
};

/** Menu items in display order. */
export const SHELL_NAV_ITEMS: ShellPrimaryView[] = [
  'converter',
  'results',
  'history',
  'catalog',
  'dictionary',
  'visuals',
  'feed',
  'stations',
  'dissemination',
];

/** Menu items that carry the Beta tag. */
export const SHELL_NAV_BETA_VIEWS = new Set<AppView>([
  'visuals',
  'feed',
  'stations',
  'dissemination',
]);

/** Pages reached from Profile. They select the Profile tool. */
export const SHELL_PROFILE_AREA_VIEWS = new Set<AppView>([
  'profile',
  'preferences',
  'privacy',
  'wis2',
]);

/** Pages that are a heading and one sentence until they are built. */
export const SHELL_PLACEHOLDER_VIEWS = [
  'results',
  'feed',
  'dissemination',
  'help',
  'profile',
  'privacy',
  'wis2',
] as const;

/** Sentence on a page that is not built yet. */
export const SHELL_PLACEHOLDER_NOTE = 'This page is being built.';

/** Accessible name of the menu button. */
export const SHELL_MENU_BUTTON_LABEL = 'Menu';

/** Tools block copy. */
export const SHELL_SIGN_IN_LABEL = 'Sign in';
export const SHELL_SIGN_OUT_LABEL = 'Sign out';
export const SHELL_SIGNED_IN_NOTE = 'Signed in';
export const SHELL_OPEN_PROFILE_LABEL = 'Open your profile';
export const SHELL_DARK_THEME_LABEL = 'Dark theme';

/** Line below the menu while Beta pages are hidden. */
export const SHELL_BETA_OFF_NOTE = 'Beta features are off.';
export const SHELL_BETA_TURN_ON_LABEL = 'Turn on';

/** Sign-out choices. */
export const SHELL_SIGN_OUT_SCOPES = [
  {
    scope: 'local',
    label: 'This device',
    hint: 'Only this session',
    aria: 'Sign out from this device only',
  },
  {
    scope: 'global',
    label: 'All devices',
    hint: 'Every signed-in session',
    aria: 'Sign out from all devices',
  },
  {
    scope: 'others',
    label: 'Other devices',
    hint: 'Keep this device signed in',
    aria: 'Sign out other devices',
  },
] as const;

/** Page footer link labels. */
export const SHELL_FOOTER_LABELS = {
  github: 'GitHub',
  pypi: 'PyPI',
  api: 'API',
  privacy: 'Privacy',
  feedback: 'Feedback',
  terms: 'Terms',
} as const;

/** Public project links in the page footer. */
export const SHELL_GITHUB_URL = 'https://github.com/EMPIRIC2/TAC-to-IWXXM';
export const SHELL_PYPI_URL = 'https://pypi.org/project/tac2iwxxm/';

/** Button on the Help page that keeps the current help checklist reachable. */
export const SHELL_OPEN_HELP_CHECKLIST_LABEL = 'Open the help checklist';

/** Links on the Profile page until the page is built. */
export const SHELL_PROFILE_LINK_VIEWS: ShellPrimaryView[] = [
  'preferences',
  'privacy',
  'wis2',
];

/**
 * True when the view renders inside the app shell as a page of its own.
 *
 * @param view - App view
 * @returns Whether the view is a shell page
 * @example
 * const _ = true;
 */
export function isShellPrimaryView(view: AppView): view is ShellPrimaryView {
  return view in SHELL_NAV_LABELS;
}

/**
 * List the menu items to show.
 *
 * @param showBeta - "Show Beta features" preference
 * @param activeView - Page that is open
 * @returns Menu items in order; Beta items only when on or when a Beta page is open
 * @example
 * const _ = true;
 */
export function visibleShellNavItems(
  showBeta: boolean,
  activeView: AppView,
): ShellPrimaryView[] {
  const betaVisible = showBeta || SHELL_NAV_BETA_VIEWS.has(activeView);
  return SHELL_NAV_ITEMS.filter(
    (view) => betaVisible || !SHELL_NAV_BETA_VIEWS.has(view),
  );
}

/**
 * Accessible name of a menu item: the label, plus "Beta" for a Beta page.
 *
 * @param view - Menu item
 * @returns Name for `aria-label` and `title`
 * @example
 * const _ = true;
 */
export function shellNavItemName(view: ShellPrimaryView): string {
  const label = SHELL_NAV_LABELS[view];
  return SHELL_NAV_BETA_VIEWS.has(view) ? `${label}, Beta` : label;
}
