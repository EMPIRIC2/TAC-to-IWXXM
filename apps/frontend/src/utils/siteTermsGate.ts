/**
 * Site terms acknowledgement before the first convert action (not app-wide gate).
 */
import { hasAcknowledgedSiteTerms } from '@/utils/privacyPreferences';

/**
 * Opens the convert gate when terms are not yet acknowledged.
 * @returns true when convert may proceed immediately
 * @example
 * const _ = true;
 */
export function ensureSiteTermsBeforeConvert(openGate: () => void): boolean {
  if (hasAcknowledgedSiteTerms()) {
    return true;
  }
  openGate();
  return false;
}

/**
 * Radix dialog open-change handler: reset acknowledgement UI when the dialog closes.
 * @example
 * const _ = true;
 */
export function onTermsDialogOpenChange(
  next: boolean,
  resetChecked: () => void,
  notifyParent: (open: boolean) => void,
): void {
  if (!next) {
    resetChecked();
  }
  notifyParent(next);
}
