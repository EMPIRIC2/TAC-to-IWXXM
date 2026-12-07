import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SiteTermsBanner } from './SiteTermsBanner';
import { SITE_TERMS_BODY } from '@/utils/siteTermsCopy';

describe('SiteTermsBanner', () => {
  it('renders the disclaimer for crawlers and operators', () => {
    render(<SiteTermsBanner />);
    expect(screen.getByTestId('site-terms-banner')).toBeInTheDocument();
    expect(screen.getByText(SITE_TERMS_BODY)).toBeInTheDocument();
  });
});
