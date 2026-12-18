/**
 * Evolve-auto test matrix: shell Live map label (was Decode visuals).
 *
 * Covers success, failure chrome, published empty/complete station, and
 * theme × selected mutations. Keeps data-testid="shell-nav-visuals" on the
 * side menu link. Live map is a Beta page: the menu shows it when "Show Beta
 * features" is on or when Live map is open.
 * Station comes from publishDecodeVisuals — no Live map station finder.
 *
 * [Corpus: product §F37] [Corpus: ui-style] [Corpus: tests]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DecodeVisualsPage } from './DecodeVisualsPage';
import { SideNav } from './SideNav';
import type { AppView } from '@/utils/appRoutes';
import { DECODE_VISUALS_OPEN, DECODE_VISUALS_TITLE } from '@/utils/decodeVisualsCopy';
import { publishDecodeVisuals } from '@/utils/decodeVisualsStore';
import { DISPLAY_PREFERENCES_STORAGE_KEY } from '@/utils/displayPreferences';
import { SHELL_NAV_LABELS } from '@/utils/shellNav';

vi.mock('@/app/components/LiveWorldMap', () => ({
  LiveWorldMap: ({ focusStation }: { focusStation?: string }) => (
    <div data-testid="live-world-map" data-focus-station={focusStation ?? ''} />
  ),
}));

const OLD_LABEL = 'Decode visuals';
const NEW_LABEL = 'Live map';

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

function assertLiveMapLabel(el: HTMLElement): void {
  expect(el).toHaveTextContent(NEW_LABEL);
  expect(el.textContent ?? '').not.toContain(OLD_LABEL);
}

describe('Live map nav label matrix', () => {
  beforeEach(() => {
    publishDecodeVisuals({ station: '', segments: [] });
    document.documentElement.classList.remove('dark');
    window.localStorage.setItem(
      DISPLAY_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ showBeta: true }),
    );
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  describe('S — success paths', () => {
    it('shows Live map on shell-nav-visuals and selects the page', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      render(<Nav activeView="converter" onNavigate={onNavigate} />);

      const tab = screen.getByTestId('shell-nav-visuals');
      assertLiveMapLabel(tab);
      expect(SHELL_NAV_LABELS.visuals).toBe(NEW_LABEL);
      expect(tab).toHaveAttribute('href', '/live-map');
      expect(tab).not.toHaveAttribute('aria-current');

      await user.click(tab);
      expect(onNavigate).toHaveBeenCalledWith('visuals');
    });

    it('shows Live map while it is open with Beta features off', () => {
      window.localStorage.clear();
      render(<Nav activeView="visuals" />);
      assertLiveMapLabel(screen.getByTestId('shell-nav-visuals'));
    });

    it('page heading uses Live map when the visuals view is active', () => {
      render(
        <>
          <Nav activeView="visuals" />
          <DecodeVisualsPage />
        </>,
      );
      assertLiveMapLabel(screen.getByTestId('shell-nav-visuals'));
      expect(screen.getByTestId('shell-nav-visuals')).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(
        screen.getByRole('heading', { name: DECODE_VISUALS_TITLE }),
      ).toHaveTextContent(NEW_LABEL);
      expect(screen.getByTestId('decode-visuals-page')).toBeInTheDocument();
    });
  });

  describe('F — failure / empty chrome still shows Live map', () => {
    it('leaves Live map out of the menu when Beta features are off', () => {
      window.localStorage.clear();
      render(<Nav activeView="converter" />);
      expect(screen.queryByTestId('shell-nav-visuals')).not.toBeInTheDocument();
      expect(screen.queryByText(OLD_LABEL)).not.toBeInTheDocument();
    });

    it('empty station state keeps Live map title and never Decode visuals', () => {
      render(<DecodeVisualsPage />);
      expect(
        screen.getByRole('heading', { name: DECODE_VISUALS_TITLE }),
      ).toHaveTextContent(NEW_LABEL);
      expect(screen.getByTestId('decode-visuals-empty')).toBeInTheDocument();
      expect(screen.queryByText(OLD_LABEL)).not.toBeInTheDocument();
    });

    it('page still labeled Live map when the map region is present without a station', () => {
      render(<DecodeVisualsPage />);
      expect(screen.getByTestId('decode-visuals-page')).toBeInTheDocument();
      expect(screen.getByTestId('live-world-map')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: NEW_LABEL })).toBeInTheDocument();
      expect(document.body.textContent ?? '').not.toContain(OLD_LABEL);
    });
  });

  describe('V — published station chrome (no Live map station finder)', () => {
    it('V+: complete published ICAO keeps Live map title while heading shows station', () => {
      publishDecodeVisuals({
        station: 'KJFK',
        segments: [{ code: '27015KT', explanation: 'Wind' }],
      });
      render(<DecodeVisualsPage />);
      expect(
        screen.getByRole('heading', { name: DECODE_VISUALS_TITLE }),
      ).toHaveTextContent(NEW_LABEL);
      expect(screen.getByTestId('decode-visuals-heading')).toBeInTheDocument();
      expect(screen.queryByTestId('decode-visuals-station')).not.toBeInTheDocument();
      expect(screen.queryByText(OLD_LABEL)).not.toBeInTheDocument();
    });

    it('V−: empty published station keeps empty chrome and Live map title', () => {
      publishDecodeVisuals({ station: '', segments: [] });
      render(<DecodeVisualsPage />);
      expect(screen.getByTestId('decode-visuals-empty')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: DECODE_VISUALS_TITLE }),
      ).toHaveTextContent(NEW_LABEL);
      expect(screen.queryByTestId('decode-visuals-station')).not.toBeInTheDocument();
      expect(screen.queryByText(OLD_LABEL)).not.toBeInTheDocument();
    });
  });

  describe('M — theme × selected mutations (label stable)', () => {
    const themes = ['light', 'dark'] as const;
    const selections = [
      { activeView: 'converter' as const, selected: false },
      { activeView: 'visuals' as const, selected: true },
    ];

    for (const theme of themes) {
      for (const { activeView, selected } of selections) {
        it(`${theme} × ${selected ? 'selected' : 'unselected'} shows Live map`, () => {
          if (theme === 'dark') {
            document.documentElement.classList.add('dark');
          } else {
            document.documentElement.classList.remove('dark');
          }
          render(<Nav activeView={activeView} />);
          const tab = screen.getByTestId('shell-nav-visuals');
          assertLiveMapLabel(tab);
          expect(tab.getAttribute('aria-current')).toBe(selected ? 'page' : null);
          expect(within(tab).queryByText(OLD_LABEL)).not.toBeInTheDocument();
        });
      }
    }
  });

  describe('Read / affordance copy', () => {
    it('Open Live map affordance string never says Decode visuals', () => {
      expect(DECODE_VISUALS_OPEN).toBe('Open Live map');
      expect(DECODE_VISUALS_OPEN).not.toContain(OLD_LABEL);
      expect(DECODE_VISUALS_TITLE).toBe(NEW_LABEL);
    });
  });
});
