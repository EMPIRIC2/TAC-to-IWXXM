/**
 * Privacy page: plain text on what is stored, and the way to Profile.
 * [Corpus: fr FR-049 FR-102] [Corpus: tests TC-UIR3-PRIVACY]
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { PRIVACY_SECTIONS } from '@/utils/privacyPageCopy';
import { PrivacyPage } from './PrivacyPage';

it('says what is stored and asks for nothing', () => {
  render(<PrivacyPage onNavigate={vi.fn()} />);
  expect(
    screen.getByRole('heading', { level: 1, name: 'Privacy' }),
  ).toBeInTheDocument();
  for (const section of PRIVACY_SECTIONS) {
    expect(screen.getByRole('region', { name: section.title })).toBeInTheDocument();
  }
  expect(screen.getByTestId('privacy-page')).toHaveTextContent(
    'There are no usage analytics.',
  );
  // No optional collection to switch, and no unfilled placeholder text.
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByTestId('privacy-page').textContent).not.toMatch(
    /\[|\]|example\.org/,
  );
});

it('links to Profile', async () => {
  const onNavigate = vi.fn();
  render(<PrivacyPage onNavigate={onNavigate} />);
  await userEvent.click(screen.getByTestId('privacy-manage'));
  expect(onNavigate).toHaveBeenCalledWith('profile');
});
