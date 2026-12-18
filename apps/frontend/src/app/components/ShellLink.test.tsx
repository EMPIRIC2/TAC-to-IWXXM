/**
 * In-app link: real href, click without a reload, modifier-click left to
 * the browser.
 * [Corpus: system-spec §Page URLs]
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ShellLink } from './ShellLink';

describe('ShellLink', () => {
  it.each([
    ['converter', '/'],
    ['catalog', '/rule-catalogs'],
    ['feed', '/live-feed'],
    ['wis2', '/wis2-setup'],
  ] as const)('links %s to its own URL %s', (view, path) => {
    render(
      <ShellLink view={view} onNavigate={vi.fn()}>
        Open
      </ShellLink>,
    );
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', path);
  });

  it('opens the page without a reload on a plain click', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(
      <ShellLink view="history" onNavigate={onNavigate}>
        History
      </ShellLink>,
    );

    await user.click(screen.getByRole('link', { name: 'History' }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('history');
  });

  it('cancels the browser navigation on a plain click', () => {
    render(
      <ShellLink view="history" onNavigate={vi.fn()}>
        History
      </ShellLink>,
    );
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.click(screen.getByRole('link', { name: 'History' }))).toBe(false);
  });

  it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const)(
    'leaves a %s click to the browser so the href opens a new tab or window',
    (modifier) => {
      const onNavigate = vi.fn();
      render(
        <ShellLink view="history" onNavigate={onNavigate}>
          History
        </ShellLink>,
      );

      const notCancelled = fireEvent.click(
        screen.getByRole('link', { name: 'History' }),
        {
          [modifier]: true,
        },
      );
      expect(notCancelled).toBe(true);
      expect(onNavigate).not.toHaveBeenCalled();
    },
  );

  it('passes other anchor attributes through', () => {
    render(
      <ShellLink
        view="profile"
        onNavigate={vi.fn()}
        aria-current="page"
        aria-label="Profile page"
        data-testid="profile-link"
      >
        Profile
      </ShellLink>,
    );
    const link = screen.getByTestId('profile-link');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAccessibleName('Profile page');
    expect(link).toHaveAttribute('href', '/profile');
  });
});
