import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';

/**
 * Clears web storage and records site-terms acknowledgement for convert workflow tests.
 * @example
 * // import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';
 * // resetWorkbenchTestStorage();
 * true;
 */
export function resetWorkbenchTestStorage(): void {
  localStorage.clear();
  sessionStorage.clear();
  acknowledgeSiteTerms();
}
