/**
 * Pages that are not built yet: a heading and one sentence. Profile keeps
 * Preferences reachable.
 * [Corpus: tech-spec TR-U07] [Corpus: ui-style §Page frame]
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PlaceholderPage, ShellPlaceholderPages } from './PlaceholderPage';

describe('PlaceholderPage', () => {
  it('shows the page name as the heading and the being-built sentence', () => {
    render(<PlaceholderPage view="results" />);
    const page = screen.getByTestId('results-page');
    expect(page).toBe(screen.getByRole('main', { name: 'Results' }));
    expect(
      within(page).getByRole('heading', { level: 1, name: 'Results' }),
    ).toBeInTheDocument();
    expect(page).toHaveTextContent('This page is being built.');
  });

  it('renders content below the heading', () => {
    render(
      <PlaceholderPage view="profile">
        <p data-testid="extra">More</p>
      </PlaceholderPage>,
    );
    expect(
      within(screen.getByTestId('profile-page')).getByTestId('extra'),
    ).toHaveTextContent('More');
  });
});

describe('ShellPlaceholderPages', () => {
  it.each(['converter', 'history', 'preferences', 'login', 'notFound'] as const)(
    'renders nothing on %s, which has its own page',
    (view) => {
      const { container } = render(
        <ShellPlaceholderPages view={view} onNavigate={vi.fn()} onOpenHelp={vi.fn()} />,
      );
      expect(container).toBeEmptyDOMElement();
    },
  );

  it.each([
    ['results', 'Results'],
    ['feed', 'Live feed'],
    ['dissemination', 'Dissemination'],
    ['privacy', 'Privacy'],
    ['wis2', 'WIS2 setup'],
  ] as const)('shows only the heading and sentence on %s', (view, heading) => {
    render(
      <ShellPlaceholderPages view={view} onNavigate={vi.fn()} onOpenHelp={vi.fn()} />,
    );
    const page = screen.getByTestId(`${view}-page`);
    expect(
      within(page).getByRole('heading', { level: 1, name: heading }),
    ).toBeInTheDocument();
    expect(page).toHaveTextContent('This page is being built.');
    expect(screen.queryByTestId('profile-links')).not.toBeInTheDocument();
    expect(within(page).queryByRole('link')).not.toBeInTheDocument();
  });

  it('lists Preferences, Privacy and WIS2 setup on the Profile page', () => {
    render(
      <ShellPlaceholderPages
        view="profile"
        onNavigate={vi.fn()}
        onOpenHelp={vi.fn()}
      />,
    );
    const page = screen.getByTestId('profile-page');
    expect(
      within(page).getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeInTheDocument();
    const links = within(screen.getByTestId('profile-links')).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Preferences', '/preferences'],
      ['Privacy', '/privacy'],
      ['WIS2 setup', '/wis2-setup'],
    ]);
  });

  it.each([
    ['workbench-open-preferences', 'preferences'],
    ['profile-open-privacy', 'privacy'],
    ['profile-open-wis2', 'wis2'],
  ])('Profile link %s opens %s without a reload', async (testId, view) => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(
      <ShellPlaceholderPages
        view="profile"
        onNavigate={onNavigate}
        onOpenHelp={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId(testId));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith(view);
  });

  it('Help page has a button that opens the help checklist', async () => {
    const user = userEvent.setup();
    const onOpenHelp = vi.fn();
    render(
      <ShellPlaceholderPages
        view="help"
        onNavigate={vi.fn()}
        onOpenHelp={onOpenHelp}
      />,
    );
    expect(screen.getByTestId('help-page')).toHaveTextContent('Help');
    // Opposite state: the Profile links are not on the Help page.
    expect(screen.queryByTestId('profile-links')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open the help checklist' }));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });
});
