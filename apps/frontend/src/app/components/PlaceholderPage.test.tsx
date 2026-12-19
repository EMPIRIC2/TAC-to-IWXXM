/**
 * Pages that are not built yet: a heading and one sentence.
 * [Corpus: tech-spec TR-U07] [Corpus: ui-style §Page frame]
 */

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import { PlaceholderPage } from './PlaceholderPage';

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
