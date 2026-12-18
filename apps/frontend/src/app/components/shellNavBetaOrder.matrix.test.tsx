/**
 * Evolve-auto test matrix: side menu order, Beta tags, and the "Show Beta
 * features" preference.
 *
 * Menu order: Convert, Results, History, Rule catalogs, Code names, then the
 * Beta pages Live map, Live feed, Station health, Dissemination. Beta pages
 * show only when the preference is on or a Beta page is open. Glossary is
 * not a menu item.
 *
 * S / F / V cover presence, order, and absence on non-beta items.
 * M covers the selected item, the theme class, and the preference change.
 *
 * [Corpus: product §F37/F39] [Corpus: fr FR-082 FR-083 FR-084]
 * [Corpus: ui-style §Side menu] [Corpus: tests]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SideNav } from './SideNav';
import type { AppView, ShellPrimaryView } from '@/utils/appRoutes';
import { BETA_BADGE_LABEL } from '@/utils/betaFeedback';
import {
  DISPLAY_PREFERENCES_STORAGE_KEY,
  writeDisplayPreferences,
} from '@/utils/displayPreferences';
import {
  SHELL_BETA_OFF_NOTE,
  SHELL_NAV_BETA_VIEWS,
  SHELL_NAV_ITEMS,
  SHELL_NAV_LABELS,
} from '@/utils/shellNav';

const EXPECTED_ORDER: ShellPrimaryView[] = [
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

const BETA_ITEMS: ShellPrimaryView[] = ['visuals', 'feed', 'stations', 'dissemination'];

const NON_BETA_ITEMS: ShellPrimaryView[] = EXPECTED_ORDER.filter(
  (view) => !SHELL_NAV_BETA_VIEWS.has(view),
);

function ids(views: ShellPrimaryView[]): string[] {
  return views.map((view) => `shell-nav-${view}`);
}

function Nav(props: { activeView: AppView; onNavigate?: (view: AppView) => void }) {
  return (
    <SideNav
      activeView={props.activeView}
      onNavigate={props.onNavigate ?? (() => undefined)}
      isGuest
      userEmail=""
      onLogout={() => undefined}
      onOpenHelp={() => undefined}
    />
  );
}

function showBeta(): void {
  window.localStorage.setItem(
    DISPLAY_PREFERENCES_STORAGE_KEY,
    JSON.stringify({ showBeta: true }),
  );
}

function itemOrder(): string[] {
  return within(screen.getByTestId('app-shell-nav'))
    .getAllByRole('listitem')
    .map((item) => within(item).getByRole('link').getAttribute('data-testid') ?? '');
}

function assertBetaOn(view: ShellPrimaryView): void {
  const item = screen.getByTestId(`shell-nav-${view}`);
  expect(within(item).getByTestId(`shell-nav-${view}-beta`)).toHaveTextContent(
    BETA_BADGE_LABEL,
  );
  expect(item).toHaveTextContent(SHELL_NAV_LABELS[view]);
  expect(item).toHaveAccessibleName(`${SHELL_NAV_LABELS[view]}, ${BETA_BADGE_LABEL}`);
}

function assertNoBetaOn(view: ShellPrimaryView): void {
  const item = screen.getByTestId(`shell-nav-${view}`);
  expect(screen.queryByTestId(`shell-nav-${view}-beta`)).not.toBeInTheDocument();
  expect(within(item).queryByText(BETA_BADGE_LABEL)).not.toBeInTheDocument();
  expect(item).toHaveAccessibleName(SHELL_NAV_LABELS[view]);
}

describe('Side menu beta + order matrix', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  describe('S — success paths', () => {
    it('lists the five pages, then the four Beta pages, when Beta features are on', () => {
      showBeta();
      render(<Nav activeView="converter" />);
      expect(SHELL_NAV_ITEMS).toEqual(EXPECTED_ORDER);
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
      expect(itemOrder().slice(-4)).toEqual(ids(BETA_ITEMS));
      expect(screen.queryByTestId('shell-nav-beta-off')).not.toBeInTheDocument();
    });

    it('shows Beta on the four Beta pages only', () => {
      showBeta();
      render(<Nav activeView="converter" />);
      for (const view of BETA_ITEMS) {
        assertBetaOn(view);
      }
      for (const view of NON_BETA_ITEMS) {
        assertNoBetaOn(view);
      }
    });

    it('lists only the five pages when Beta features are off', () => {
      render(<Nav activeView="converter" />);
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
      expect(screen.getByTestId('shell-nav-beta-off')).toHaveTextContent(
        SHELL_BETA_OFF_NOTE,
      );
    });

    it('navigates when clicking beta items', async () => {
      showBeta();
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      render(<Nav activeView="converter" onNavigate={onNavigate} />);
      for (const view of BETA_ITEMS) {
        await user.click(screen.getByTestId(`shell-nav-${view}`));
        expect(onNavigate).toHaveBeenLastCalledWith(view);
      }
      expect(onNavigate).toHaveBeenCalledTimes(BETA_ITEMS.length);
    });

    it('opens Preferences from the "Turn on" link when Beta features are off', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      render(<Nav activeView="converter" onNavigate={onNavigate} />);
      const turnOn = screen.getByTestId('shell-nav-beta-turn-on');
      expect(turnOn).toHaveAttribute('href', '/preferences');
      await user.click(turnOn);
      expect(onNavigate).toHaveBeenCalledWith('preferences');
    });
  });

  describe('M — selected item, theme, and preference mutations', () => {
    it('shows the Beta pages when a Beta page is open with the preference off', () => {
      const { rerender } = render(<Nav activeView="converter" />);
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
      rerender(<Nav activeView="visuals" />);
      expect(screen.getByTestId('shell-nav-visuals')).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
      for (const view of BETA_ITEMS) {
        assertBetaOn(view);
      }
      rerender(<Nav activeView="history" />);
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
    });

    it.each(BETA_ITEMS)('keeps beta + order when %s is the open page', (view) => {
      render(<Nav activeView={view} />);
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
      for (const item of EXPECTED_ORDER) {
        expect(
          screen.getByTestId(`shell-nav-${item}`).getAttribute('aria-current'),
        ).toBe(item === view ? 'page' : null);
      }
      for (const beta of BETA_ITEMS) {
        assertBetaOn(beta);
      }
      for (const other of NON_BETA_ITEMS) {
        assertNoBetaOn(other);
      }
    });

    it('adds and removes the Beta pages when the preference changes', () => {
      render(<Nav activeView="converter" />);
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
      act(() => {
        writeDisplayPreferences({ showBeta: true });
      });
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
      expect(screen.queryByTestId('shell-nav-beta-off')).not.toBeInTheDocument();
      act(() => {
        writeDisplayPreferences({ showBeta: false });
      });
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
      expect(screen.getByTestId('shell-nav-beta-off')).toBeInTheDocument();
    });

    it('keeps beta tags under dark theme class mutation', () => {
      showBeta();
      document.documentElement.classList.add('dark');
      render(<Nav activeView="stations" />);
      for (const view of BETA_ITEMS) {
        assertBetaOn(view);
      }
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
    });
  });

  describe('F — failure / empty chrome', () => {
    it('selects no item when Preferences is open', () => {
      showBeta();
      render(<Nav activeView="preferences" />);
      expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
      for (const item of within(screen.getByTestId('app-shell-nav')).getAllByRole(
        'link',
      )) {
        expect(item).not.toHaveAttribute('aria-current');
      }
      expect(itemOrder()).toEqual(ids(EXPECTED_ORDER));
    });

    it('hides the Beta pages when the stored preference cannot be read', () => {
      window.localStorage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, '{not json');
      render(<Nav activeView="converter" />);
      expect(itemOrder()).toEqual(ids(NON_BETA_ITEMS));
      expect(screen.getByTestId('shell-nav-beta-off')).toBeInTheDocument();
    });

    it('rejects inventing beta on Convert when navigation handler is a no-op', async () => {
      showBeta();
      const user = userEvent.setup();
      render(<Nav activeView="converter" />);
      await user.click(screen.getByTestId('shell-nav-converter'));
      assertNoBetaOn('converter');
    });
  });

  describe('V — menu render validation', () => {
    it('V+: SHELL_NAV_ITEMS and beta set agree with the rendered menu', () => {
      showBeta();
      render(<Nav activeView="catalog" />);
      expect([...SHELL_NAV_BETA_VIEWS].sort()).toEqual([...BETA_ITEMS].sort());
      for (const view of SHELL_NAV_ITEMS) {
        expect(screen.getByTestId(`shell-nav-${view}`)).toHaveTextContent(
          SHELL_NAV_LABELS[view],
        );
      }
      expect(screen.getAllByTestId(/^shell-nav-.*-beta$/)).toHaveLength(
        BETA_ITEMS.length,
      );
    });

    it('V−: Glossary and unknown view ids are not menu items and get no beta', () => {
      showBeta();
      render(<Nav activeView="glossary" />);
      expect(SHELL_NAV_ITEMS).not.toContain('glossary');
      for (const id of ['glossary', 'preferences', 'profiles', 'dissemination-ops']) {
        expect(screen.queryByTestId(`shell-nav-${id}`)).not.toBeInTheDocument();
        expect(screen.queryByTestId(`shell-nav-${id}-beta`)).not.toBeInTheDocument();
      }
      for (const item of within(screen.getByTestId('app-shell-nav')).getAllByRole(
        'link',
      )) {
        expect(item).not.toHaveAttribute('aria-current');
      }
    });
  });
});
