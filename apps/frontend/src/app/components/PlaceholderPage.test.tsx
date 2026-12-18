/**
 * Pages that are not built yet: a heading and one sentence.
 * [Corpus: tech-spec TR-U07] [Corpus: ui-style §Page frame]
 */

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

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
  it.each([
    'converter',
    'history',
    'preferences',
    'login',
    'notFound',
    'help',
    'profile',
    'privacy',
  ] as const)('renders nothing on %s, which has its own page', (view) => {
    const { container } = render(<ShellPlaceholderPages view={view} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['results', 'Results'],
    ['feed', 'Live feed'],
    ['dissemination', 'Dissemination'],
    ['wis2', 'WIS2 setup'],
  ] as const)('shows only the heading and sentence on %s', (view, heading) => {
    render(<ShellPlaceholderPages view={view} />);
    const page = screen.getByTestId(`${view}-page`);
    expect(
      within(page).getByRole('heading', { level: 1, name: heading }),
    ).toBeInTheDocument();
    expect(page).toHaveTextContent('This page is being built.');
    expect(within(page).queryByRole('link')).not.toBeInTheDocument();
  });
});
