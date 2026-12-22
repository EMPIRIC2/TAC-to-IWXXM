/**
 * Consent for usage analytics and error reports.
 *
 * Both are off until the operator allows them. The choice is kept in the
 * browser with a random client id (no name, no email) and sent to the API so
 * the server refuses data without consent. Essential storage needs no consent.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17]
 */

import privacyNotice from '@/data/privacyNotice.json';

/** Browser storage key of the consent record. */
export const CONSENT_STORAGE_KEY = 'tac-to-iwxxm.consent';

/** Browser storage key of the random client id. */
export const CLIENT_ID_STORAGE_KEY = 'tac-to-iwxxm.client-id';

/** Window event sent after the consent choice changes in this tab. */
export const CONSENT_EVENT = 'tac-consent-change';

/**
 * Where the choice was made.
 * @example
 * const _ = true;
 */
export type ConsentSource = 'banner' | 'privacy_page' | 'delete';

/**
 * The stored choice.
 * @example
 * const _ = true;
 */
export interface ConsentRecord {
  /** Usage analytics allowed. */
  analytics: boolean;
  /** Error reports allowed. */
  errorReports: boolean;
  /** When the choice was made (ISO 8601, UTC). */
  recordedAt: string;
  /** Where it was made. */
  source: ConsentSource;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SOURCES: ConsentSource[] = ['banner', 'privacy_page', 'delete'];

/** Client id kept in memory when browser storage is blocked. */
let memoryClientId: string | null = null;
/** Choice kept in memory when browser storage is blocked. */
let memoryRecord: ConsentRecord | null = null;

/**
 * Make a version 4 UUID from the browser's random source.
 *
 * @returns UUID string
 * @example
 * const _ = true;
 */
export function newClientId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Read storage; a blocked store gives null.
 */
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Write storage; true when it worked.
 */
function writeStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * The random client id for this browser. Made on first use.
 *
 * @returns UUID that names this browser's analytics data
 * @example
 * const _ = true;
 */
export function getClientId(): string {
  const stored = readStorage(CLIENT_ID_STORAGE_KEY);
  if (stored && UUID_PATTERN.test(stored)) {
    return stored;
  }
  if (memoryClientId) {
    return memoryClientId;
  }
  const id = newClientId();
  if (!writeStorage(CLIENT_ID_STORAGE_KEY, id)) {
    memoryClientId = id;
  }
  return id;
}

/**
 * Check a parsed value is a consent record.
 *
 * @param value - Parsed storage value
 * @returns The record, or null when the shape is wrong
 * @example
 * const _ = true;
 */
export function normalizeConsent(value: unknown): ConsentRecord | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const recordedAt = typeof raw.recordedAt === 'string' ? raw.recordedAt : '';
  if (
    typeof raw.analytics !== 'boolean' ||
    typeof raw.errorReports !== 'boolean' ||
    Number.isNaN(Date.parse(recordedAt)) ||
    !SOURCES.includes(raw.source as ConsentSource)
  ) {
    return null;
  }
  return {
    analytics: raw.analytics,
    errorReports: raw.errorReports,
    recordedAt,
    source: raw.source as ConsentSource,
  };
}

/**
 * Read the stored choice.
 *
 * @returns The choice, or null when none is stored or it is unreadable
 * @example
 * const _ = true;
 */
export function readConsent(): ConsentRecord | null {
  const stored = readStorage(CONSENT_STORAGE_KEY);
  if (stored === null) {
    return memoryRecord;
  }
  try {
    return normalizeConsent(JSON.parse(stored));
  } catch {
    return null;
  }
}

/**
 * True when the browser sends a Do Not Track or Global Privacy Control signal.
 *
 * @param nav - Navigator to read
 * @returns Whether the signal is on
 * @example
 * const _ = true;
 */
export function doNotTrackSignal(
  nav: Navigator & { globalPrivacyControl?: boolean } = navigator,
): boolean {
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

/** Months before the app asks again (placeholder until the operator sets it). */
export const REASK_MONTHS: number = privacyNotice.reAskInterval.months;

/**
 * Whether the first-visit banner should ask.
 *
 * @param record - Stored choice
 * @param now - Current time
 * @param dnt - Browser privacy signal; when on, the app does not ask and sends nothing
 * @returns True when there is no choice yet, or it is older than the re-ask interval
 * @example
 * const _ = true;
 */
export function consentNeedsAsking(
  record: ConsentRecord | null,
  now: Date,
  dnt: boolean,
): boolean {
  if (dnt) {
    return false;
  }
  if (!record) {
    return true;
  }
  const expires = new Date(record.recordedAt);
  expires.setUTCMonth(expires.getUTCMonth() + REASK_MONTHS);
  return now.getTime() >= expires.getTime();
}

/**
 * Store a choice in this browser and tell this tab.
 *
 * @param choice - What is allowed and where it was chosen
 * @param now - Time of the choice
 * @returns The stored record
 * @example
 * const _ = true;
 */
export function storeConsent(
  choice: Pick<ConsentRecord, 'analytics' | 'errorReports' | 'source'>,
  now: Date = new Date(),
): ConsentRecord {
  const record: ConsentRecord = { ...choice, recordedAt: now.toISOString() };
  if (!writeStorage(CONSENT_STORAGE_KEY, JSON.stringify(record))) {
    memoryRecord = record;
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: record }));
  return record;
}

/**
 * Forget the choice and the client id (Clear all local data).
 * @example
 * const _ = true;
 */
export function forgetConsent(): void {
  memoryRecord = null;
  memoryClientId = null;
  try {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
    localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
  } catch {
    // Storage blocked: the memory copies above are already gone.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: null }));
}

/**
 * Sentence for the outcome of a choice.
 *
 * @param analytics - Usage analytics allowed
 * @param errorReports - Error reports allowed
 * @returns Sentence for the banner's closing line
 * @example
 * const _ = true;
 */
export function consentResultText(analytics: boolean, errorReports: boolean): string {
  if (analytics && errorReports) {
    return 'Usage analytics and error reports are on.';
  }
  if (analytics) {
    return 'Usage analytics is on.';
  }
  return errorReports ? 'Error reports are on.' : 'Analytics is off. Nothing is sent.';
}
