/**
 * Side menu: page links in order, Beta pages behind "Show Beta features",
 * and the menu button.
 * [Corpus: fr FR-082 FR-083 FR-084] [Corpus: ui-style §Side menu]
 * [Corpus: system-spec §Page URLs]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AppView } from '@/utils/appRoutes';
import {
  DISPLAY_PREFERENCES_STORAGE_KEY,
  writeDisplayPreferences,
} from '@/utils/displayPreferences';

vi.mock('@/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

import { SideNav } from './SideNav';
import type { SideNavToolsProps } from './SideNavTools';

const DEFAULT_WIDTH = window.innerWidth;
const STABLE_VIEWS = ['converter', 'results', 'history', 'catalog', 'dictionary'];
const BETA_VIEWS = ['visuals', 'feed', 'stations', 'dissemination'];

function setWidth(width: number) {
  window.innerWidth = width;
}

function resizeTo(width: number) {
  act(() => {
    setWidth(width);
    window.dispatchEvent(new Event('resize'));
  });
}

function turnOnBeta() {
  localStorage.setItem(
    DISPLAY_PREFERENCES_STORAGE_KEY,
    JSON.stringify({ showBeta: true }),
  );
}

function renderNav(overrides: Partial<SideNavToolsProps> = {}) {
  const props: SideNavToolsProps = {
    activeView: 'converter',
    onNavigate: vi.fn(),
    isGuest: true,
    userEmail: 'operator@example.org',
    onLogout: vi.fn(),
    onOpenHelp: vi.fn(),
    ...overrides,
  };
  const view = render(<SideNav {...props} />);
  return { ...props, ...view };
}

/** Views of the menu items, in display order. */
function menuViews() {
  return within(screen.getByTestId('app-shell-nav'))
    .getAllByRole('listitem')
    .map((item) =>
      within(item)
        .getByRole('link')
        .getAttribute('data-testid')
        ?.replace('shell-nav-', ''),
    );
}

describe('SideNav', () => {
  beforeEach(() => {
    localStorage.clear();
    setWidth(1280);
  });

  afterEach(() => {
    setWidth(DEFAULT_WIDTH);
  });

  describe('page links', () => {
    it('is a Primary navigation landmark that the menu button controls', () => {
      renderNav();
      const nav = screen.getByRole('navigation', { name: 'Primary' });
      expect(nav).toBe(screen.getByTestId('app-shell-nav'));
      expect(screen.getByTestId('shell-nav-menu-button')).toHaveAttribute(
        'aria-controls',
        nav.id,
      );
    });

    it('lists the pages as links with their own URLs, with no tab roles', () => {
      turnOnBeta();
      renderNav();
      const links = within(screen.getByTestId('app-shell-nav')).getAllByRole('link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        '/',
        '/results',
        '/history',
        '/rule-catalogs',
        '/code-names',
        '/live-map',
        '/live-feed',
        '/station-health',
        '/dissemination',
      ]);
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
      expect(screen.queryByTestId('shell-nav-glossary')).not.toBeInTheDocument();
    });

    it('names each item by its label, plus Beta on a Beta page', () => {
      turnOnBeta();
      renderNav();
      const catalog = screen.getByTestId('shell-nav-catalog');
      expect(catalog).toHaveAccessibleName('Rule catalogs');
      expect(catalog).toHaveAttribute('title', 'Rule catalogs');
      expect(catalog).toHaveTextContent('Rule catalogs');
      expect(screen.queryByTestId('shell-nav-catalog-beta')).not.toBeInTheDocument();

      const stations = screen.getByTestId('shell-nav-stations');
      expect(stations).toHaveAccessibleName('Station health, Beta');
      expect(stations).toHaveAttribute('title', 'Station health, Beta');
      expect(screen.getByTestId('shell-nav-stations-beta')).toHaveTextContent('Beta');
    });

    it.each<AppView>(['converter', 'history', 'catalog', 'feed', 'dissemination'])(
      'marks only %s as the open page',
      (activeView) => {
        turnOnBeta();
        renderNav({ activeView });
        const current = within(screen.getByTestId('app-shell-nav'))
          .getAllByRole('link')
          .filter((link) => link.getAttribute('aria-current') === 'page');
        expect(current).toEqual([screen.getByTestId(`shell-nav-${activeView}`)]);
      },
    );

    it.each<AppView>(['glossary', 'preferences', 'login', 'notFound'])(
      'marks no item on %s, which has no menu item',
      (activeView) => {
        renderNav({ activeView });
        for (const link of within(screen.getByTestId('app-shell-nav')).getAllByRole(
          'link',
        )) {
          expect(link).not.toHaveAttribute('aria-current');
        }
      },
    );

    it('opens a page without a reload when an item is clicked', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderNav();
      await user.click(screen.getByTestId('shell-nav-history'));
      expect(onNavigate).toHaveBeenCalledTimes(1);
      expect(onNavigate).toHaveBeenCalledWith('history');
    });

    it('leaves a modifier-click to the browser', () => {
      const { onNavigate } = renderNav();
      const notCancelled = fireEvent.click(screen.getByTestId('shell-nav-history'), {
        metaKey: true,
      });
      expect(notCancelled).toBe(true);
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it('opens Convert from the brand link', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderNav({ activeView: 'history' });
      const brand = screen.getByTestId('shell-nav-brand');
      expect(brand).toHaveTextContent('TAC to IWXXM');
      expect(brand).toHaveAttribute('href', '/');
      await user.click(brand);
      expect(onNavigate).toHaveBeenCalledWith('converter');
    });

    it('passes the tools block its props, navigation and help', async () => {
      const user = userEvent.setup();
      const { onNavigate, onOpenHelp } = renderNav({
        isGuest: false,
        activeView: 'profile',
      });
      expect(screen.getByTestId('shell-account-card')).toHaveTextContent(
        'operator@example.org',
      );
      expect(screen.getByTestId('shell-tool-profile')).toHaveAttribute(
        'aria-current',
        'page',
      );
      await user.click(screen.getByTestId('shell-tool-profile'));
      expect(onNavigate).toHaveBeenCalledWith('profile');
      await user.click(screen.getByTestId('convert-help-open'));
      expect(onOpenHelp).toHaveBeenCalledTimes(1);
    });
  });

  describe('Beta pages', () => {
    it('hides Beta pages by default and says how to turn them on', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderNav();
      expect(menuViews()).toEqual(STABLE_VIEWS);

      const note = screen.getByTestId('shell-nav-beta-off');
      expect(note).toHaveTextContent('Beta features are off. Turn on');
      const turnOn = screen.getByTestId('shell-nav-beta-turn-on');
      expect(turnOn).toHaveAttribute('href', '/preferences');
      await user.click(turnOn);
      expect(onNavigate).toHaveBeenCalledWith('preferences');
    });

    it('shows Beta pages after the stable pages when Show Beta features is on', () => {
      turnOnBeta();
      renderNav();
      expect(menuViews()).toEqual([...STABLE_VIEWS, ...BETA_VIEWS]);
      expect(screen.queryByTestId('shell-nav-beta-off')).not.toBeInTheDocument();
      for (const view of BETA_VIEWS) {
        expect(screen.getByTestId(`shell-nav-${view}-beta`)).toHaveTextContent('Beta');
      }
    });

    it.each<AppView>(['visuals', 'feed', 'stations', 'dissemination'])(
      'shows Beta pages while the Beta page %s is open, with the preference off',
      (activeView) => {
        renderNav({ activeView });
        expect(menuViews()).toEqual([...STABLE_VIEWS, ...BETA_VIEWS]);
        expect(screen.queryByTestId('shell-nav-beta-off')).not.toBeInTheDocument();
        expect(screen.getByTestId(`shell-nav-${activeView}`)).toHaveAttribute(
          'aria-current',
          'page',
        );
      },
    );

    it('hides Beta pages again after leaving a Beta page with the preference off', () => {
      const props = renderNav({ activeView: 'feed' });
      expect(menuViews()).toEqual([...STABLE_VIEWS, ...BETA_VIEWS]);
      props.rerender(
        <SideNav
          activeView="history"
          onNavigate={props.onNavigate}
          isGuest
          userEmail=""
          onLogout={props.onLogout}
          onOpenHelp={props.onOpenHelp}
        />,
      );
      expect(menuViews()).toEqual(STABLE_VIEWS);
      expect(screen.getByTestId('shell-nav-beta-off')).toBeInTheDocument();
    });

    it('follows the preference when it changes while the menu is open', () => {
      renderNav();
      expect(menuViews()).toEqual(STABLE_VIEWS);

      act(() => {
        writeDisplayPreferences({ showBeta: true });
      });
      expect(menuViews()).toEqual([...STABLE_VIEWS, ...BETA_VIEWS]);
      expect(screen.queryByTestId('shell-nav-beta-off')).not.toBeInTheDocument();

      act(() => {
        writeDisplayPreferences({ showBeta: false });
      });
      expect(menuViews()).toEqual(STABLE_VIEWS);
      expect(screen.getByTestId('shell-nav-beta-off')).toBeInTheDocument();
    });
  });

  describe('menu button', () => {
    it('is named Menu', () => {
      renderNav();
      expect(screen.getByRole('button', { name: 'Menu' })).toBe(
        screen.getByTestId('shell-nav-menu-button'),
      );
    });

    it.each([
      [1280, 'true', 'false'],
      [1101, 'true', 'false'],
      [1100, 'false', 'true'],
      [800, 'false', 'true'],
      [640, 'false', 'true'],
      [375, 'false', 'true'],
    ])(
      'at %i px starts with aria-expanded=%s and a click makes it %s',
      async (width, before, after) => {
        setWidth(width);
        const user = userEvent.setup();
        renderNav();
        const button = screen.getByTestId('shell-nav-menu-button');
        const nav = screen.getByTestId('shell-side-nav');
        expect(button).toHaveAttribute('aria-expanded', before);
        expect(nav).not.toHaveClass('is-toggled');

        await user.click(button);
        expect(button).toHaveAttribute('aria-expanded', after);
        expect(nav).toHaveClass('is-toggled');

        await user.click(button);
        expect(button).toHaveAttribute('aria-expanded', before);
        expect(nav).not.toHaveClass('is-toggled');
      },
    );

    it('follows the window width when it changes', () => {
      renderNav();
      const button = screen.getByTestId('shell-nav-menu-button');
      expect(button).toHaveAttribute('aria-expanded', 'true');
      resizeTo(900);
      expect(button).toHaveAttribute('aria-expanded', 'false');
      resizeTo(1400);
      expect(button).toHaveAttribute('aria-expanded', 'true');
    });

    it('stops following the window width after unmount', () => {
      const removeSpy = vi.spyOn(window, 'removeEventListener');
      const { unmount } = renderNav();
      unmount();
      expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));
    });

    it.each([640, 375])(
      'closes the opened menu after navigation at %i px (top bar)',
      async (width) => {
        setWidth(width);
        const user = userEvent.setup();
        const { onNavigate } = renderNav();
        const button = screen.getByTestId('shell-nav-menu-button');
        await user.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'true');

        await user.click(screen.getByTestId('shell-nav-history'));
        expect(onNavigate).toHaveBeenCalledWith('history');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByTestId('shell-side-nav')).not.toHaveClass('is-toggled');
      },
    );

    it('closes the opened menu after navigation from the tools block at 600 px', async () => {
      setWidth(600);
      const user = userEvent.setup();
      const { onNavigate } = renderNav();
      const button = screen.getByTestId('shell-nav-menu-button');
      await user.click(button);
      await user.click(screen.getByTestId('sign-in-button'));
      expect(onNavigate).toHaveBeenCalledWith('login');
      expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it.each([641, 1280])(
      'keeps the toggled state after navigation at %i px',
      async (width) => {
        setWidth(width);
        const user = userEvent.setup();
        const { onNavigate } = renderNav();
        await user.click(screen.getByTestId('shell-nav-menu-button'));
        await user.click(screen.getByTestId('shell-nav-history'));
        expect(onNavigate).toHaveBeenCalledWith('history');
        expect(screen.getByTestId('shell-side-nav')).toHaveClass('is-toggled');
      },
    );
  });
});
