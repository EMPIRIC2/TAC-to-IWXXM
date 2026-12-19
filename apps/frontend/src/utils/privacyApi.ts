/**
 * Client for the privacy API: consent record, usage events, error reports,
 * copy of the data, and delete. Every call names the browser by its random
 * client id only, always in the body so it stays out of URLs and access logs. [Corpus: api §Privacy] [Corpus: tech-spec TR-17]
 */

import { apiUrl, productApiHeaders } from './apiBase';

/**
 * Consent as the API returns it.
 * @example
 * const _ = true;
 */
export interface ApiConsent {
  client_id: string;
  analytics: boolean;
  error_reports: boolean;
  source: string;
  dnt: boolean;
  policy_version: string;
  recorded_at: string;
}

/**
 * One usage event as sent to the API. No free text is allowed.
 * @example
 * const _ = true;
 */
export interface UsageEventPayload {
  name: string;
  page: string;
  occurred_at: string;
  product?: string | null;
  duration_ms?: number | null;
  viewport_w?: number | null;
  viewport_h?: number | null;
  browser?: string | null;
}

/**
 * One error report as sent to the API.
 * @example
 * const _ = true;
 */
export interface ErrorReportPayload {
  kind: string;
  message: string;
  page: string;
  occurred_at: string;
  browser?: string | null;
  stack?: string | null;
}

/**
 * Copy of everything held for one client id.
 * @example
 * const _ = true;
 */
export interface PrivacyExport {
  client_id: string;
  exported_at: string;
  consent_history: Record<string, unknown>[];
  usage_events: Record<string, unknown>[];
  error_reports: Record<string, unknown>[];
}

/**
 * Result of a delete.
 * @example
 * const _ = true;
 */
export interface PrivacyDeleteResult {
  deleted_usage_events: number;
  deleted_error_reports: number;
}

/**
 * Error with the HTTP status of a failed call.
 * @example
 * const _ = true;
 */
export class PrivacyApiError extends Error {
  /** HTTP status, or 0 when the request did not reach the API. */
  readonly status: number;

  /**
   * Make the error.
   *
   * @param message - What failed
   * @param status - HTTP status
   */
  constructor(message: string, status: number) {
    super(message);
    this.name = 'PrivacyApiError';
    this.status = status;
  }
}

/**
 * Send a request and read the JSON reply.
 */
async function call<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      headers: productApiHeaders({ 'Content-Type': 'application/json' }),
    });
  } catch {
    throw new PrivacyApiError('The privacy service could not be reached.', 0);
  }
  if (!response.ok) {
    throw new PrivacyApiError(
      `The privacy service answered ${response.status}.`,
      response.status,
    );
  }
  return (await response.json()) as T;
}

/**
 * Record a consent choice on the server.
 *
 * @param clientId - Browser's random id
 * @param choice - What is allowed, where, and the browser signal
 * @returns The stored record
 * @example
 * const _ = true;
 */
export function postConsent(
  clientId: string,
  choice: { analytics: boolean; errorReports: boolean; source: string; dnt: boolean },
): Promise<ApiConsent> {
  return call<ApiConsent>('/privacy/consent', {
    method: 'POST',
    // A withdrawal must reach the server even when the page closes next.
    keepalive: true,
    body: JSON.stringify({
      client_id: clientId,
      analytics: choice.analytics,
      error_reports: choice.errorReports,
      source: choice.source,
      dnt: choice.dnt,
    }),
  });
}

/**
 * Read the consent the server holds for this browser.
 *
 * @param clientId - Browser's random id
 * @returns The record, or null when the server has none (404)
 * @example
 * const _ = true;
 */
export async function getServerConsent(clientId: string): Promise<ApiConsent | null> {
  try {
    return await call<ApiConsent>(
      `/privacy/consent?client_id=${encodeURIComponent(clientId)}`,
      { method: 'GET' },
    );
  } catch (error) {
    if (error instanceof PrivacyApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Send usage events. Refused by the server without analytics consent.
 *
 * @param clientId - Browser's random id
 * @param events - Up to 50 events
 * @param keepalive - Let the request finish while the page closes
 * @returns Count the server accepted
 * @example
 * const _ = true;
 */
export function postUsageEvents(
  clientId: string,
  events: UsageEventPayload[],
  keepalive = false,
): Promise<{ accepted: number }> {
  return call('/privacy/events', {
    method: 'POST',
    keepalive,
    body: JSON.stringify({ client_id: clientId, events }),
  });
}

/**
 * Send one error report. Refused by the server without consent.
 *
 * @param clientId - Browser's random id
 * @param report - The error
 * @returns Count the server accepted
 * @example
 * const _ = true;
 */
export function postErrorReport(
  clientId: string,
  report: ErrorReportPayload,
): Promise<{ accepted: number }> {
  return call('/privacy/error-reports', {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId, ...report }),
  });
}

/**
 * Get a copy of everything held for this browser.
 *
 * @param clientId - Browser's random id
 * @returns The copy
 * @example
 * const _ = true;
 */
export function exportPrivacyData(clientId: string): Promise<PrivacyExport> {
  return call<PrivacyExport>('/privacy/export', {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId }),
  });
}

/**
 * Delete usage events and error reports for this browser; both turn off.
 *
 * @param clientId - Browser's random id
 * @returns Counts deleted
 * @example
 * const _ = true;
 */
export function deletePrivacyData(clientId: string): Promise<PrivacyDeleteResult> {
  return call<PrivacyDeleteResult>('/privacy/delete', {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId }),
  });
}
