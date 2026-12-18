/**
 * Make a consent choice: store it in the browser, drop queued events when
 * analytics turns off, and record it on the server.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17]
 */

import {
  doNotTrackSignal,
  forgetConsent,
  getClientId,
  storeConsent,
  type ConsentRecord,
  type ConsentSource,
} from './consent';
import { deletePrivacyData, postConsent, type PrivacyDeleteResult } from './privacyApi';
import { clearUsageQueue, trackUsage } from './usageAnalytics';

/**
 * Result of a choice: the record, and whether the server has it.
 * @example
 * const _ = true;
 */
export interface ChoiceResult {
  record: ConsentRecord;
  recordedOnServer: boolean;
}

/**
 * Store and send a consent choice.
 *
 * @param analytics - Usage analytics allowed
 * @param errorReports - Error reports allowed
 * @param source - Banner or Privacy page
 * @returns The record and whether the server recorded it
 * @example
 * const _ = true;
 */
export async function chooseConsent(
  analytics: boolean,
  errorReports: boolean,
  source: Exclude<ConsentSource, 'delete'>,
): Promise<ChoiceResult> {
  const record = storeConsent({ analytics, errorReports, source });
  if (!analytics) {
    clearUsageQueue();
  }
  let recordedOnServer = true;
  try {
    await postConsent(getClientId(), {
      analytics,
      errorReports,
      source,
      dnt: doNotTrackSignal(),
    });
  } catch {
    recordedOnServer = false;
  }
  if (analytics) {
    trackUsage('consent_changed', source === 'banner' ? '/' : '/privacy');
  }
  return { record, recordedOnServer };
}

/**
 * Delete what the server holds for this browser and turn both off.
 *
 * @returns Counts deleted
 * @throws PrivacyApiError when the server cannot delete; nothing changes locally then
 * @example
 * const _ = true;
 */
export async function deleteCollectedData(): Promise<PrivacyDeleteResult> {
  const result = await deletePrivacyData(getClientId());
  clearUsageQueue();
  storeConsent({ analytics: false, errorReports: false, source: 'delete' });
  return result;
}

/**
 * Forget the choice and the client id with all other local data.
 * @example
 * const _ = true;
 */
export function forgetLocalConsent(): void {
  clearUsageQueue();
  forgetConsent();
}
