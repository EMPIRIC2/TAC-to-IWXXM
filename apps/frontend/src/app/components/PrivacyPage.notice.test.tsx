/**
 * Privacy page once the operator has set the full privacy notice link.
 * [Corpus: fr FR-100] [Corpus: tests TC-UIR3-002]
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PrivacyPage } from './PrivacyPage';

vi.mock('@/data/privacyNotice.json', () => ({
  default: {
    hostingCountry: { value: 'Barbados', placeholder: false },
    retentionPeriod: { value: '13 months', placeholder: false },
    reAskInterval: { value: '12 months', months: 12, placeholder: false },
    dataController: { value: 'CMO', placeholder: false },
    privacyContact: { value: 'privacy@cmo.example', placeholder: false },
    privacyNoticeUrl: { value: 'https://cmo.example/privacy', placeholder: false },
    signInProviders: { value: 'Email', placeholder: false },
  },
}));

describe('PrivacyPage with operator values', () => {
  it('links the full notice and shows the operator values', () => {
    render(<PrivacyPage onNavigate={vi.fn()} />);
    expect(
      screen.getByRole('link', { name: 'Read the full privacy notice' }),
    ).toHaveAttribute('href', 'https://cmo.example/privacy');
    expect(screen.queryByTestId('privacy-notice-placeholder')).toBeNull();
    expect(screen.getByTestId('privacy-email')).toHaveAttribute(
      'href',
      'mailto:privacy@cmo.example',
    );
  });
});
