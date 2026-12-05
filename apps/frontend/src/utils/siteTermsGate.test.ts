import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ensureSiteTermsBeforeConvert } from './siteTermsGate';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { withSiteTermsGateStorage } from '@/test/setup';

describe('ensureSiteTermsBeforeConvert', () => {
  beforeEach(() => {
    withSiteTermsGateStorage(() => {
      localStorage.clear();
    });
  });

  it('returns true when terms were already acknowledged', () => {
    acknowledgeSiteTerms();
    const openGate = vi.fn();
    expect(ensureSiteTermsBeforeConvert(openGate)).toBe(true);
    expect(openGate).not.toHaveBeenCalled();
  });

  it('opens the gate and returns false when terms are missing', () => {
    const openGate = vi.fn();
    expect(ensureSiteTermsBeforeConvert(openGate)).toBe(false);
    expect(openGate).toHaveBeenCalledTimes(1);
  });
});
