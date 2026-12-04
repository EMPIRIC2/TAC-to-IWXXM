/**
 * Evolve-auto test matrix: beta badges + rightmost order for Live map and
 * Station health shell nav tabs.
 *
 * S / F / V cover presence, order, and absence on non-beta tabs.
 * M is N/A (nav render does not mutate prefs or durable state) — covered as
 * theme × selected chrome mutations only.
 *
 * [Corpus: product §F37/F39] [Corpus: ui-style UX-2026-12-04-beta-nav-live-map-station-health]
 * [Corpus: tests]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  AppShellNav,
  SHELL_NAV_BETA_VIEWS,
  SHELL_NAV_LABELS,
  SHELL_NAV_TABS,
  type ShellPrimaryView,
} from './AppShellNav';
import { BETA_BADGE_LABEL } from '@/utils/betaFeedback';

const EXPECTED_ORDER: ShellPrimaryView[] = [
  'converter',
  'history',
  'catalog',
  'dictionary',
  'glossary',
  'visuals',
  'stations',
];

const NON_BETA_TABS: ShellPrimaryView[] = EXPECTED_ORDER.filter(
  (view) => !SHELL_NAV_BETA_VIEWS.has(view),
);

function tabOrder(): string[] {
  return within(screen.getByTestId('app-shell-nav'))
    .getAllByRole('tab')
    .map((el) => el.getAttribute('data-testid') ?? '');
}

function assertBetaOn(view: 'visuals' | 'stations'): void {
  const tab = screen.getByTestId(`shell-nav-${view}`);
  expect(within(tab).getByTestId(`shell-nav-${view}-beta`)).toBeInTheDocument();
  expect(within(tab).getByTestId('beta-badge')).toHaveTextContent(BETA_BADGE_LABEL);
  expect(tab).toHaveTextContent(SHELL_NAV_LABELS[view]);
}

function assertNoBetaOn(view: ShellPrimaryView): void {
  const tab = screen.getByTestId(`shell-nav-${view}`);
  expect(screen.queryByTestId(`shell-nav-${view}-beta`)).not.toBeInTheDocument();
  expect(within(tab).queryByTestId('beta-badge')).not.toBeInTheDocument();
}

describe('Shell nav beta + rightmost order matrix', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  describe('S — success paths', () => {
    it('places Live map and Station health as the two rightmost tabs', () => {
      render(<AppShellNav activeView="converter" onNavigate={() => undefined} />);
      expect(SHELL_NAV_TABS).toEqual(EXPECTED_ORDER);
      expect(tabOrder()).toEqual(EXPECTED_ORDER.map((view) => `shell-nav-${view}`));
      const lastTwo = tabOrder().slice(-2);
      expect(lastTwo).toEqual(['shell-nav-visuals', 'shell-nav-stations']);
    });

    it('shows Beta on Live map and Station health only', () => {
      render(<AppShellNav activeView="converter" onNavigate={() => undefined} />);
      assertBetaOn('visuals');
      assertBetaOn('stations');
      for (const view of NON_BETA_TABS) {
        assertNoBetaOn(view);
      }
    });

    it('navigates when clicking beta tabs', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      render(<AppShellNav activeView="converter" onNavigate={onNavigate} />);
      await user.click(screen.getByTestId('shell-nav-visuals'));
      expect(onNavigate).toHaveBeenCalledWith('visuals');
      await user.click(screen.getByTestId('shell-nav-stations'));
      expect(onNavigate).toHaveBeenCalledWith('stations');
    });
  });

  describe('M — chrome mutations (prefs mutation N/A)', () => {
    it('keeps beta + order when selected tab mutates to Live map', () => {
      const { rerender } = render(
        <AppShellNav activeView="converter" onNavigate={() => undefined} />,
      );
      expect(tabOrder().slice(-2)).toEqual(['shell-nav-visuals', 'shell-nav-stations']);
      rerender(<AppShellNav activeView="visuals" onNavigate={() => undefined} />);
      expect(screen.getByTestId('shell-nav-visuals')).toHaveAttribute(
        'aria-selected',
        'true',
      );
      assertBetaOn('visuals');
      assertBetaOn('stations');
      expect(tabOrder().slice(-2)).toEqual(['shell-nav-visuals', 'shell-nav-stations']);
    });

    it('keeps beta + order when selected tab mutates to Station health', () => {
      const { rerender } = render(
        <AppShellNav activeView="history" onNavigate={() => undefined} />,
      );
      rerender(<AppShellNav activeView="stations" onNavigate={() => undefined} />);
      expect(screen.getByTestId('shell-nav-stations')).toHaveAttribute(
        'aria-selected',
        'true',
      );
      assertBetaOn('stations');
      assertBetaOn('visuals');
      for (const view of NON_BETA_TABS) {
        assertNoBetaOn(view);
      }
    });

    it('keeps beta badges under dark theme class mutation', () => {
      document.documentElement.classList.add('dark');
      render(<AppShellNav activeView="stations" onNavigate={() => undefined} />);
      assertBetaOn('visuals');
      assertBetaOn('stations');
      expect(tabOrder().at(-1)).toBe('shell-nav-stations');
      expect(tabOrder().at(-2)).toBe('shell-nav-visuals');
    });
  });

  describe('F — failure / empty chrome still renders beta nav', () => {
    it('still renders beta tabs when Preferences is active (no selected tab)', () => {
      render(<AppShellNav activeView="preferences" onNavigate={() => undefined} />);
      expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
      for (const tab of within(screen.getByTestId('app-shell-nav')).getAllByRole(
        'tab',
      )) {
        expect(tab).toHaveAttribute('aria-selected', 'false');
      }
      assertBetaOn('visuals');
      assertBetaOn('stations');
      expect(tabOrder().slice(-2)).toEqual(['shell-nav-visuals', 'shell-nav-stations']);
    });

    it('rejects inventing beta on Convert when navigation handler is a no-op', async () => {
      const user = userEvent.setup();
      render(<AppShellNav activeView="converter" onNavigate={() => undefined} />);
      await user.click(screen.getByTestId('shell-nav-converter'));
      assertNoBetaOn('converter');
      expect(
        within(screen.getByTestId('shell-nav-converter')).queryByText(BETA_BADGE_LABEL),
      ).toBeNull();
    });
  });

  describe('V — nav render validation', () => {
    it('V+: SHELL_NAV_TABS and beta set agree with rendered strip', () => {
      render(<AppShellNav activeView="catalog" onNavigate={() => undefined} />);
      expect(SHELL_NAV_TABS).toEqual(EXPECTED_ORDER);
      expect([...SHELL_NAV_BETA_VIEWS].sort()).toEqual(['stations', 'visuals']);
      for (const view of SHELL_NAV_TABS) {
        expect(screen.getByTestId(`shell-nav-${view}`)).toHaveTextContent(
          SHELL_NAV_LABELS[view],
        );
      }
      assertBetaOn('visuals');
      assertBetaOn('stations');
    });

    it('V−: invalid / unknown shell view id is not a tab and does not get beta', () => {
      render(<AppShellNav activeView="converter" onNavigate={() => undefined} />);
      expect(
        screen.queryByTestId('shell-nav-dissemination-ops'),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('shell-nav-profiles')).not.toBeInTheDocument();
      expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('shell-nav-dissemination-ops-beta'),
      ).not.toBeInTheDocument();
      // Only the two declared beta wrappers exist.
      expect(screen.getAllByTestId(/shell-nav-.*-beta$/)).toHaveLength(2);
    });
  });
});
