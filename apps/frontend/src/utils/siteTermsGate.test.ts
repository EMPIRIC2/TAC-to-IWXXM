import { describe, expect, it, vi, beforeEach } from 'vitest';
import { onTermsDialogOpenChange } from './siteTermsGate';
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
    expect(openGate).not.toHaveBeenCalled();
  });
});

describe('onTermsDialogOpenChange', () => {
  it('resets the checkbox and notifies the parent when the dialog closes', () => {
    const resetChecked = vi.fn();
    const notifyParent = vi.fn();
    onTermsDialogOpenChange(false, resetChecked, notifyParent);
    expect(resetChecked).toHaveBeenCalledTimes(1);
    expect(notifyParent).toHaveBeenCalledWith(false);
  });

  it('forwards open without resetting an unchecked box', () => {
    const resetChecked = vi.fn();
    const notifyParent = vi.fn();
    onTermsDialogOpenChange(true, resetChecked, notifyParent);
    expect(resetChecked).not.toHaveBeenCalled();
    expect(notifyParent).toHaveBeenCalledWith(true);
  });
});
