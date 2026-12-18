/**
 * App shell: side menu, page content, and the shared page footer.
 * [Corpus: fr FR-082] [Corpus: ui-style §Side menu §Page footer]
 * [Corpus: tech-spec TR-U04]
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AppView } from '@/utils/appRoutes';

vi.mock('@/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

import { AppShell, type AppShellProps } from './AppShell';

function renderShell(overrides: Partial<AppShellProps> = {}) {
  const props: AppShellProps = {
    activeView: 'history',
    onNavigate: vi.fn(),
    isGuest: true,
    userEmail: 'operator@example.org',
    onLogout: vi.fn(),
    onOpenHelp: vi.fn(),
    children: <p data-testid="page-content">Page content</p>,
    ...overrides,
  };
  render(<AppShell {...props} />);
  return props;
}

describe('AppShell', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders the side menu beside the page content', () => {
    renderShell();
    const shell = screen.getByTestId('app-shell');
    expect(within(shell).getByTestId('shell-side-nav')).toBeInTheDocument();
    expect(within(shell).getByTestId('page-content')).toHaveTextContent('Page content');
  });

  it('passes the open page, navigation and help to the side menu', async () => {
    const user = userEvent.setup();
    const { onNavigate, onOpenHelp } = renderShell({
      activeView: 'catalog',
      isGuest: false,
    });
    expect(screen.getByTestId('shell-nav-catalog')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByTestId('shell-account-card')).toHaveTextContent(
      'operator@example.org',
    );
    await user.click(screen.getByTestId('shell-nav-history'));
    expect(onNavigate).toHaveBeenCalledWith('history');
    await user.click(screen.getByTestId('convert-help-open'));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });

  it('adds a screen-reader heading and no footer on Convert', () => {
    renderShell({ activeView: 'converter' });
    expect(
      screen.getByRole('heading', { level: 1, name: 'TAC to IWXXM' }),
    ).toBeInTheDocument();
    // Convert renders its own footer.
    expect(screen.queryByTestId('operator-footer')).not.toBeInTheDocument();
    expect(screen.getByTestId('page-content')).toBeInTheDocument();
  });

  it.each<AppView>([
    'history',
    'catalog',
    'glossary',
    'visuals',
    'preferences',
    'profile',
    'login',
    'notFound',
  ])('adds the footer and no heading of its own on %s', (activeView) => {
    renderShell({ activeView });
    expect(screen.getByTestId('operator-footer')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('opens and closes privacy settings from the footer', async () => {
    const user = userEvent.setup();
    renderShell();
    expect(screen.queryByTestId('privacy-settings-dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open privacy settings' }));
    const dialog = await screen.findByTestId('privacy-settings-dialog');
    expect(screen.queryByTestId('site-terms-dialog')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByTestId('privacy-settings-dialog')).not.toBeInTheDocument();
    });
  });

  it('opens and closes the terms of service from the footer', async () => {
    const user = userEvent.setup();
    renderShell();
    expect(screen.queryByTestId('site-terms-dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open terms of service' }));
    const dialog = await screen.findByTestId('site-terms-dialog');
    expect(screen.queryByTestId('privacy-settings-dialog')).not.toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Close terms of service' }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('site-terms-dialog')).not.toBeInTheDocument();
    });
  });

  it('reopens a footer dialog after it was closed', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole('button', { name: 'Open terms of service' }));
    await user.click(
      await screen.findByRole('button', { name: 'Close terms of service' }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('site-terms-dialog')).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Open terms of service' }));
    expect(await screen.findByTestId('site-terms-dialog')).toBeInTheDocument();
  });
});
