/**
 * Make a consent choice: store it in the browser, drop queued events when
 * analytics turns off, and record it on the server.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17]
 */

import {
  doNotTrackSignal,
  forgetConsent,
  getClientId,
  readConsent,
  storeConsent,
  type ConsentRecord,
  type ConsentSource,
} from './consent';
import {
  deletePrivacyData,
  getServerConsent,
  postConsent,
  type PrivacyDeleteResult,
} from './privacyApi';
import { clearUsageQueue, trackUsage } from './usageAnalytics';

/** Consent posts run one after another, so the last choice is the last stored. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Run a consent call after the ones before it.
 *
 * @param send - The call
 * @returns Whether it succeeded
 * @example
 * const _ = true;
 */
export function sendInOrder(send: () => Promise<unknown>): Promise<boolean> {
  const result = queue.then(send).then(
    () => true,
    () => false,
  );
  queue = result;
  return result;
}

/**
 * Bring the server's record in line with this browser's choice (a post that
 * was lost to a closed page or a rate limit). The browser's choice wins.
 *
 * @returns Whether the server now holds the browser's choice
 * @example
 * const _ = true;
 */
export async function reconcileConsent(): Promise<boolean> {
  const local = readConsent();
  if (!local) {
    return true;
  }
  try {
    const server = await getServerConsent(getClientId());
    if (
      server &&
      server.analytics === local.analytics &&
      server.error_reports === local.errorReports
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return sendInOrder(() =>
    postConsent(getClientId(), {
      analytics: local.analytics,
      errorReports: local.errorReports,
      source: local.source === 'banner' ? 'banner' : 'privacy_page',
      dnt: doNotTrackSignal(),
    }),
  );
}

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
  const recordedOnServer = await sendInOrder(() =>
    postConsent(getClientId(), {
      analytics,
      errorReports,
      source,
      dnt: doNotTrackSignal(),
    }),
  );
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
