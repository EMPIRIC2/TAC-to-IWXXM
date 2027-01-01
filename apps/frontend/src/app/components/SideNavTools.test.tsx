/**
 * Side menu tools block: Sign in or the account card, Help, Profile, and
 * the Dark theme switch.
 * [Corpus: ui-style §Side menu] [Corpus: product §F21 §F31]
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AppView } from '@/utils/appRoutes';

const signOutWithScope = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock('sonner', () => ({ toast }));

vi.mock('@/utils/supabase/logout', () => ({
  signOutWithScope,
}));

import { SideNavTools, type SideNavToolsProps } from './SideNavTools';

function renderTools(overrides: Partial<SideNavToolsProps> = {}) {
  const props: SideNavToolsProps = {
    activeView: 'converter',
    onNavigate: vi.fn(),
    isGuest: true,
    userEmail: 'operator@example.org',
    onLogout: vi.fn(),
    ...overrides,
  };
  render(<SideNavTools {...props} />);
  return props;
}

/** Let the mocked sign-out promise settle. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('SideNavTools', () => {
  beforeEach(() => {
    signOutWithScope.mockReset();
    signOutWithScope.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('guest', () => {
    it('shows Sign in as a link to /login and no account card', () => {
      renderTools();
      const signIn = screen.getByTestId('sign-in-button');
      expect(signIn).toBe(screen.getByRole('link', { name: 'Sign in' }));
      expect(signIn).toHaveAttribute('href', '/login');
      expect(screen.queryByTestId('shell-account-card')).not.toBeInTheDocument();
      expect(screen.queryByTestId('logout-button')).not.toBeInTheDocument();
    });

    it('opens the login page without a reload', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderTools();
      await user.click(screen.getByTestId('sign-in-button'));
      expect(onNavigate).toHaveBeenCalledWith('login');
    });
  });

  describe('signed in', () => {
    it('shows the account card with initials and email, and no Sign in link', () => {
      renderTools({ isGuest: false });
      const card = screen.getByTestId('shell-account-card');
      expect(card).toHaveTextContent('OP');
      expect(card).toHaveTextContent('operator@example.org');
      expect(card).toHaveTextContent('Signed in');
      expect(screen.queryByTestId('sign-in-button')).not.toBeInTheDocument();
    });

    it('opens Profile from the account card', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderTools({ isGuest: false });
      const link = screen.getByRole('link', { name: 'Open your profile' });
      expect(link).toHaveAttribute('href', '/profile');
      await user.click(link);
      expect(onNavigate).toHaveBeenCalledWith('profile');
    });

    it('toggles the three-choice sign-out menu', async () => {
      const user = userEvent.setup();
      renderTools({ isGuest: false });
      const signOut = screen.getByTestId('logout-button');
      const card = screen.getByTestId('shell-account-card');
      expect(signOut).toHaveTextContent('Sign out');
      expect(signOut).toHaveAttribute('aria-expanded', 'false');
      expect(within(card).getAllByRole('button')).toHaveLength(1);

      await user.click(signOut);
      expect(signOut).toHaveAttribute('aria-expanded', 'true');
      for (const [name, label, hint] of [
        ['Sign out from this device only', 'This device', 'Only this session'],
        ['Sign out from all devices', 'All devices', 'Every signed-in session'],
        ['Sign out other devices', 'Other devices', 'Keep this device signed in'],
      ] as const) {
        const choice = within(card).getByRole('button', { name });
        expect(choice).toHaveTextContent(label);
        expect(choice).toHaveTextContent(hint);
      }

      await user.click(signOut);
      expect(signOut).toHaveAttribute('aria-expanded', 'false');
      expect(within(card).getAllByRole('button')).toHaveLength(1);
      expect(signOutWithScope).not.toHaveBeenCalled();
    });

    it.each([
      ['Sign out from this device only', 'local'],
      ['Sign out from all devices', 'global'],
    ])(
      '%s signs out with scope %s, then clears the session after 500 ms',
      async (name, scope) => {
        vi.useFakeTimers();
        const { onLogout } = renderTools({ isGuest: false });
        fireEvent.click(screen.getByTestId('logout-button'));
        fireEvent.click(screen.getByRole('button', { name }));
        await settle();

        expect(signOutWithScope).toHaveBeenCalledTimes(1);
        expect(signOutWithScope).toHaveBeenCalledWith(scope);
        expect(screen.getByTestId('logout-button')).toHaveAttribute(
          'aria-expanded',
          'false',
        );
        expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
        expect(onLogout).not.toHaveBeenCalled();

        act(() => {
          vi.advanceTimersByTime(499);
        });
        expect(onLogout).not.toHaveBeenCalled();
        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(onLogout).toHaveBeenCalledTimes(1);
      },
    );

    it('keeps this device signed in when the other devices are signed out', async () => {
      vi.useFakeTimers();
      const { onLogout } = renderTools({ isGuest: false });
      fireEvent.click(screen.getByTestId('logout-button'));
      fireEvent.click(screen.getByRole('button', { name: 'Sign out other devices' }));
      await settle();

      expect(signOutWithScope).toHaveBeenCalledWith('others');
      expect(toast.success).toHaveBeenCalledWith('Your other devices are signed out.');
      expect(screen.getByTestId('logout-button')).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(onLogout).not.toHaveBeenCalled();
    });

    it('keeps the menu open and the session when sign-out fails', async () => {
      vi.useFakeTimers();
      signOutWithScope.mockResolvedValue(false);
      const { onLogout } = renderTools({ isGuest: false });
      fireEvent.click(screen.getByTestId('logout-button'));
      fireEvent.click(
        screen.getByRole('button', { name: 'Sign out from all devices' }),
      );
      await settle();

      expect(signOutWithScope).toHaveBeenCalledWith('global');
      expect(screen.getByTestId('logout-button')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(onLogout).not.toHaveBeenCalled();
    });
  });

  describe('Help and Profile tools', () => {
    it('Help is a link to the Help page and is selected only there', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderTools();
      const help = screen.getByTestId('shell-tool-help');
      expect(help).toHaveAttribute('href', '/help');
      expect(help).toHaveTextContent('Help');
      expect(help).toHaveAttribute('data-selected', 'false');
      expect(help).not.toHaveAttribute('aria-current');

      await user.click(help);
      expect(onNavigate).toHaveBeenCalledWith('help');
    });

    it('marks Help as the current page on the Help page', () => {
      renderTools({ activeView: 'help' });
      const help = screen.getByTestId('shell-tool-help');
      expect(help).toHaveAttribute('data-selected', 'true');
      expect(help).toHaveAttribute('aria-current', 'page');
      // Opposite state: Profile is not selected on the Help page.
      expect(screen.getByTestId('shell-tool-profile')).toHaveAttribute(
        'data-selected',
        'false',
      );
    });

    it('Profile links to /profile and opens it without a reload', async () => {
      const user = userEvent.setup();
      const { onNavigate } = renderTools();
      const profile = screen.getByTestId('shell-tool-profile');
      expect(profile).toBe(screen.getByRole('link', { name: 'Profile' }));
      expect(profile).toHaveAttribute('href', '/profile');

      await user.click(profile);
      expect(onNavigate).toHaveBeenCalledWith('profile');
    });

    it.each<[AppView, string, string | null]>([
      ['converter', 'false', null],
      ['glossary', 'false', null],
      ['profile', 'true', 'page'],
      ['preferences', 'true', null],
      ['privacy', 'true', null],
    ])('on %s: Profile selected=%s current=%s', (activeView, selected, current) => {
      renderTools({ activeView });
      const profile = screen.getByTestId('shell-tool-profile');
      expect(profile).toHaveAttribute('data-selected', selected);
      expect(profile.getAttribute('aria-current')).toBe(current);
    });
  });

  it('holds the Dark theme switch', () => {
    renderTools();
    expect(
      within(screen.getByTestId('shell-nav-tools')).getByRole('switch', {
        name: 'Dark theme',
      }),
    ).toBe(screen.getByTestId('theme-toggle'));
  });
});
