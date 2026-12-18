/**
 * Side menu data: labels, order, Beta pages, and shell copy.
 * [Corpus: fr FR-082 FR-083 FR-084] [Corpus: ui-style §Side menu] [Corpus: tests]
 */
import { describe, expect, it } from 'vitest';

import { APP_ROUTES, type AppView, type ShellPrimaryView } from './appRoutes';
import {
  SHELL_BETA_OFF_NOTE,
  SHELL_BETA_TURN_ON_LABEL,
  SHELL_DARK_THEME_LABEL,
  SHELL_FOOTER_LABELS,
  SHELL_GITHUB_URL,
  SHELL_HELP_LABEL,
  SHELL_MENU_BUTTON_LABEL,
  SHELL_NAV_BETA_VIEWS,
  SHELL_NAV_ITEMS,
  SHELL_NAV_LABELS,
  SHELL_OPEN_HELP_LABEL,
  SHELL_OPEN_PROFILE_LABEL,
  SHELL_PLACEHOLDER_NOTE,
  SHELL_PLACEHOLDER_VIEWS,
  SHELL_PROFILE_AREA_VIEWS,
  SHELL_PROFILE_LINK_VIEWS,
  SHELL_PYPI_URL,
  SHELL_SIGN_IN_LABEL,
  SHELL_SIGN_OUT_LABEL,
  SHELL_SIGN_OUT_SCOPES,
  SHELL_SIGNED_IN_NOTE,
  isShellPrimaryView,
  shellNavItemName,
  visibleShellNavItems,
} from './shellNav';

const NON_BETA: ShellPrimaryView[] = [
  'converter',
  'results',
  'history',
  'catalog',
  'dictionary',
];
const BETA: ShellPrimaryView[] = ['visuals', 'feed', 'stations', 'dissemination'];

describe('side menu data', () => {
  it('names every shell page', () => {
    expect(SHELL_NAV_LABELS).toEqual({
      converter: 'Convert',
      results: 'Results',
      history: 'History',
      catalog: 'Rule catalogs',
      dictionary: 'Code names',
      glossary: 'Glossary',
      visuals: 'Live map',
      feed: 'Live feed',
      stations: 'Station health',
      dissemination: 'Dissemination',
      preferences: 'Preferences',
      profile: 'Profile',
      privacy: 'Privacy',
      wis2: 'WIS2 setup',
    });
  });

  it('orders the menu: five pages, then the four Beta pages, with no Glossary', () => {
    expect(SHELL_NAV_ITEMS).toEqual([...NON_BETA, ...BETA]);
    expect(SHELL_NAV_ITEMS).not.toContain('glossary');
    expect([...SHELL_NAV_BETA_VIEWS]).toEqual(BETA);
  });

  it('gives every labelled page a route', () => {
    const routed = new Set<AppView>(APP_ROUTES.map((route) => route.view));
    for (const view of Object.keys(SHELL_NAV_LABELS) as ShellPrimaryView[]) {
      expect(routed.has(view), view).toBe(true);
    }
  });

  it('lists the Profile area, its links, and the pages still being built', () => {
    expect([...SHELL_PROFILE_AREA_VIEWS]).toEqual([
      'profile',
      'preferences',
      'privacy',
      'wis2',
    ]);
    expect(SHELL_PROFILE_LINK_VIEWS).toEqual(['preferences', 'privacy', 'wis2']);
    expect(SHELL_PLACEHOLDER_VIEWS).toEqual([
      'results',
      'feed',
      'dissemination',
      'profile',
      'privacy',
      'wis2',
    ]);
  });

  it('keeps the shell copy', () => {
    expect(SHELL_PLACEHOLDER_NOTE).toBe('This page is being built.');
    expect(SHELL_MENU_BUTTON_LABEL).toBe('Menu');
    expect(SHELL_HELP_LABEL).toBe('Help');
    expect(SHELL_OPEN_HELP_LABEL).toBe('Open convert help checklist');
    expect(SHELL_SIGN_IN_LABEL).toBe('Sign in');
    expect(SHELL_SIGN_OUT_LABEL).toBe('Sign out');
    expect(SHELL_SIGNED_IN_NOTE).toBe('Signed in');
    expect(SHELL_OPEN_PROFILE_LABEL).toBe('Open your profile');
    expect(SHELL_DARK_THEME_LABEL).toBe('Dark theme');
    expect(SHELL_BETA_OFF_NOTE).toBe('Beta features are off.');
    expect(SHELL_BETA_TURN_ON_LABEL).toBe('Turn on');
  });

  it('offers three sign-out scopes, each with a label, hint, and name', () => {
    expect(SHELL_SIGN_OUT_SCOPES).toEqual([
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
    ]);
  });

  it('keeps the footer labels and public links', () => {
    expect(SHELL_FOOTER_LABELS).toEqual({
      github: 'GitHub',
      pypi: 'PyPI',
      api: 'API',
      privacy: 'Privacy',
      feedback: 'Feedback',
      terms: 'Terms',
    });
    expect(SHELL_GITHUB_URL).toBe('https://github.com/EMPIRIC2/TAC-to-IWXXM');
    expect(SHELL_PYPI_URL).toBe('https://pypi.org/project/tac2iwxxm/');
  });
});

describe('isShellPrimaryView', () => {
  it.each(Object.keys(SHELL_NAV_LABELS) as AppView[])('accepts %s', (view) => {
    expect(isShellPrimaryView(view)).toBe(true);
  });

  it.each(['login', 'register', 'verify', 'callback', 'reset', 'notFound'] as const)(
    'rejects %s',
    (view) => {
      expect(isShellPrimaryView(view)).toBe(false);
    },
  );
});

describe('visibleShellNavItems', () => {
  it('hides the Beta pages when the preference is off and no Beta page is open', () => {
    for (const view of [...NON_BETA, 'glossary', 'preferences', 'login'] as AppView[]) {
      expect(visibleShellNavItems(false, view), view).toEqual(NON_BETA);
    }
  });

  it('shows every item when the preference is on', () => {
    expect(visibleShellNavItems(true, 'converter')).toEqual([...NON_BETA, ...BETA]);
    expect(visibleShellNavItems(true, 'visuals')).toEqual([...NON_BETA, ...BETA]);
  });

  it.each(BETA)('shows every item while the Beta page %s is open', (view) => {
    expect(visibleShellNavItems(false, view)).toEqual([...NON_BETA, ...BETA]);
  });

  it('returns a new list and leaves the menu data unchanged', () => {
    const items = visibleShellNavItems(true, 'converter');
    expect(items).not.toBe(SHELL_NAV_ITEMS);
    items.pop();
    expect(SHELL_NAV_ITEMS).toHaveLength(9);
  });
});

describe('shellNavItemName', () => {
  it.each(NON_BETA)('uses the label alone for %s', (view) => {
    expect(shellNavItemName(view)).toBe(SHELL_NAV_LABELS[view]);
  });

  it.each([
    ['visuals', 'Live map, Beta'],
    ['feed', 'Live feed, Beta'],
    ['stations', 'Station health, Beta'],
    ['dissemination', 'Dissemination, Beta'],
  ] as const)('adds Beta to the name of %s', (view, name) => {
    expect(shellNavItemName(view)).toBe(name);
  });
});
