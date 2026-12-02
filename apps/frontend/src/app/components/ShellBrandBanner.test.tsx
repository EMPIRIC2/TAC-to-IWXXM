/**
 * ShellBrandBanner — prefs navigate / selected / dialog fallback matrix.
 *
 * [Corpus: ui-style UX-2026-12-02-prefs-banner-cog] [Corpus: product F7]
 */

import type { ComponentProps } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShellBrandBanner } from './ShellBrandBanner';
import { ThemeProvider } from './ThemeProvider';

vi.mock('./ThemeToggle', () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

const signOutWithScope = vi.fn().mockResolvedValue(true);

vi.mock('@/utils/supabase/logout', () => ({
  signOutWithScope: (...args: unknown[]) => signOutWithScope(...args),
}));

function renderBanner(props: Partial<ComponentProps<typeof ShellBrandBanner>> = {}) {
  const onOpenHelp = vi.fn();
  const onLogout = vi.fn();
  render(
    <ThemeProvider>
      <ShellBrandBanner
        isGuest
        onOpenHelp={onOpenHelp}
        onLogout={onLogout}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onOpenHelp, onLogout };
}

describe('ShellBrandBanner', () => {
  it('S: navigates to Preferences when onOpenPreferences is wired', async () => {
    const user = userEvent.setup();
    const onOpenPreferences = vi.fn();
    renderBanner({ onOpenPreferences });
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(onOpenPreferences).toHaveBeenCalledTimes(1);
  });

  it('F: opens dialog fallback when onOpenPreferences is missing', async () => {
    const user = userEvent.setup();
    const onOpenPreferencesDialog = vi.fn();
    renderBanner({ onOpenPreferencesDialog });
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(onOpenPreferencesDialog).toHaveBeenCalledTimes(1);
  });

  it('M: dark-selected Preferences when preferencesSelected', () => {
    renderBanner({ preferencesSelected: true, onOpenPreferences: vi.fn() });
    const prefs = screen.getByTestId('workbench-open-preferences');
    expect(prefs).toHaveAttribute('data-selected', 'true');
    expect(prefs).toHaveAttribute('aria-pressed', 'true');
    expect(prefs.className).toMatch(/bg-gray-900/);
  });

  it('V+: Help and Sign in controls are present', async () => {
    const user = userEvent.setup();
    const { onOpenHelp } = renderBanner({ onOpenPreferences: vi.fn() });
    expect(screen.getByTestId('workbench-top-bar')).toBeInTheDocument();
    await user.click(screen.getByTestId('convert-help-open'));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sign-in-button')).toBeInTheDocument();
  });

  it('V−: idle Preferences is not selected', () => {
    renderBanner({ preferencesSelected: false, onOpenPreferences: vi.fn() });
    expect(screen.getByTestId('workbench-open-preferences')).toHaveAttribute(
      'data-selected',
      'false',
    );
  });

  it('M: signed-in Logout opens scoped sign-out menu', async () => {
    const user = userEvent.setup();
    const { onLogout } = renderBanner({
      isGuest: false,
      onOpenPreferences: vi.fn(),
    });
    await user.click(screen.getByTestId('logout-button'));
    await user.click(
      screen.getByRole('button', { name: 'Sign out from this device only' }),
    );
    await vi.waitFor(() => {
      expect(onLogout).toHaveBeenCalled();
    });
  });

  it('M: All Devices and Other Devices scopes call signOutWithScope', async () => {
    const user = userEvent.setup();
    const { onLogout } = renderBanner({
      isGuest: false,
      onOpenPreferences: vi.fn(),
    });
    await user.click(screen.getByTestId('logout-button'));
    await user.click(screen.getByRole('button', { name: 'Sign out from all devices' }));
    await vi.waitFor(() => {
      expect(signOutWithScope).toHaveBeenCalledWith('global');
      expect(onLogout).toHaveBeenCalled();
    });

    signOutWithScope.mockClear();
    onLogout.mockClear();
    await user.click(screen.getByTestId('logout-button'));
    await user.click(screen.getByRole('button', { name: 'Sign out other devices' }));
    await vi.waitFor(() => {
      expect(signOutWithScope).toHaveBeenCalledWith('others');
      expect(onLogout).toHaveBeenCalled();
    });
  });

  it('F: scope sign-out failure leaves session signed in', async () => {
    const user = userEvent.setup();
    signOutWithScope.mockResolvedValueOnce(false);
    const { onLogout } = renderBanner({
      isGuest: false,
      onOpenPreferences: vi.fn(),
    });
    await user.click(screen.getByTestId('logout-button'));
    await user.click(
      screen.getByRole('button', { name: 'Sign out from this device only' }),
    );
    await new Promise((r) => setTimeout(r, 600));
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.getByTestId('logout-button')).toBeInTheDocument();
  });
});
