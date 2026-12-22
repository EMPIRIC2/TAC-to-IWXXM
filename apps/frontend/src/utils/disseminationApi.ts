/**
 * Client for the dissemination preparation API: status, station defaults,
 * address book, heading builder and check, and drafts. Every call needs the
 * operator's Bearer token. Nothing here sends a bulletin: sending is not
 * connected.
 * [Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: dissemination-posture]
 */

import type { WorkSessionListResponse } from '@metar/shared';

import { BETA_API_TIMEOUT_MS, betaJson, isAbortError } from './betaApi';

import type {
  HeadingValues,
  DissemReport,
  DissemStatus,
  StationDefault,
  StationDefaultInput,
  Contact,
  ContactInput,
  HeadingResult,
  HeadingCheckResult,
  DraftPayload,
  DraftSummary,
  Draft,
} from './disseminationApiTypes';

export type * from './disseminationApiTypes';

const BASE = '/dissemination';

/** Number of recent work sessions read for reports. */
export const DISSEM_SESSION_LIMIT = 50;

/**
 * List the operator's recent work sessions (History), where the converted
 * reports come from. The call stops after the Beta timeout, so the page
 * cannot stay on Loading when the service does not answer.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Sessions
 * @example
 * const _ = true;
 */
export function listDissemSessions(
  token: string,
  signal?: AbortSignal,
): Promise<WorkSessionListResponse> {
  return betaJson<WorkSessionListResponse>(
    `/work-sessions?limit=${DISSEM_SESSION_LIMIT}`,
    { token, signal, timeoutMs: BETA_API_TIMEOUT_MS },
  );
}

/**
 * Full WIS2 topics built from the operator's WIS2 setup. Empty when the
 * setup has no centre-id yet or cannot be read: the page then asks for the
 * centre-id instead of offering a topic.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Topics, such as `origin/a/wis2/xx-cmo/data/recommended/weather/aviation/metar`
 * @example
 * const _ = true;
 */
export async function listWis2Topics(
  token: string,
  signal?: AbortSignal,
): Promise<string[]> {
  try {
    const setup = await betaJson<{ topics?: string[] }>('/wis2-setup', {
      token,
      signal,
    });
    return setup.topics ?? [];
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return [];
  }
}

/**
 * Read the sending status and the sent log.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Status
 * @example
 * const _ = true;
 */
export function getDissemStatus(
  token: string,
  signal?: AbortSignal,
): Promise<DissemStatus> {
  return betaJson<DissemStatus>(`${BASE}/status`, { token, signal });
}

/**
 * List the station defaults.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Rows
 * @example
 * const _ = true;
 */
export async function listStationDefaults(
  token: string,
  signal?: AbortSignal,
): Promise<StationDefault[]> {
  const body = await betaJson<{ stations: StationDefault[] }>(
    `${BASE}/station-defaults`,
    {
      token,
      signal,
    },
  );
  return body.stations;
}

/**
 * Save the defaults of one station.
 *
 * @param token - Bearer token
 * @param icao - Station
 * @param input - New values
 * @returns Saved row
 * @example
 * const _ = true;
 */
export function saveStationDefault(
  token: string,
  icao: string,
  input: StationDefaultInput,
): Promise<StationDefault> {
  return betaJson<StationDefault>(
    `${BASE}/station-defaults/${encodeURIComponent(icao)}`,
    {
      method: 'PATCH',
      token,
      body: input,
    },
  );
}

/**
 * List the address book.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Contacts
 * @example
 * const _ = true;
 */
export async function listContacts(
  token: string,
  signal?: AbortSignal,
): Promise<Contact[]> {
  const body = await betaJson<{ contacts: Contact[] }>(`${BASE}/contacts`, {
    token,
    signal,
  });
  return body.contacts;
}

/**
 * Add a contact.
 *
 * @param token - Bearer token
 * @param input - Contact
 * @returns Saved contact
 * @example
 * const _ = true;
 */
export function createContact(token: string, input: ContactInput): Promise<Contact> {
  return betaJson<Contact>(`${BASE}/contacts`, { method: 'POST', token, body: input });
}

/**
 * Change a contact.
 *
 * @param token - Bearer token
 * @param id - Contact id
 * @param input - Contact
 * @returns Saved contact
 * @example
 * const _ = true;
 */
export function updateContact(
  token: string,
  id: string,
  input: ContactInput,
): Promise<Contact> {
  return betaJson<Contact>(`${BASE}/contacts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: input,
  });
}

/**
 * Delete a contact.
 *
 * @param token - Bearer token
 * @param id - Contact id
 * @returns Nothing
 * @example
 * const _ = true;
 */
export async function deleteContact(token: string, id: string): Promise<void> {
  await betaJson<undefined>(`${BASE}/contacts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

/**
 * Build the heading for a set of reports.
 *
 * @param token - Bearer token
 * @param reports - Reports, first one decides
 * @param signal - Abort signal
 * @returns Heading parts
 * @example
 * const _ = true;
 */
export function buildHeading(
  token: string,
  reports: DissemReport[],
  signal?: AbortSignal,
): Promise<HeadingResult> {
  return betaJson<HeadingResult>(`${BASE}/heading`, {
    method: 'POST',
    token,
    body: { reports },
    signal,
  });
}

/**
 * Check heading parts.
 *
 * @param token - Bearer token
 * @param values - Heading parts
 * @param signal - Abort signal
 * @returns Field errors
 * @example
 * const _ = true;
 */
export function checkHeading(
  token: string,
  values: HeadingValues,
  signal?: AbortSignal,
): Promise<HeadingCheckResult> {
  return betaJson<HeadingCheckResult>(`${BASE}/heading/check`, {
    method: 'POST',
    token,
    body: values,
    signal,
  });
}

/**
 * List the drafts.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns Drafts
 * @example
 * const _ = true;
 */
export async function listDrafts(
  token: string,
  signal?: AbortSignal,
): Promise<DraftSummary[]> {
  const body = await betaJson<{ drafts: DraftSummary[] }>(`${BASE}/drafts`, {
    token,
    signal,
  });
  return body.drafts;
}

/**
 * Read one draft.
 *
 * @param token - Bearer token
 * @param id - Draft id
 * @returns Draft
 * @example
 * const _ = true;
 */
export function getDraft(token: string, id: string): Promise<Draft> {
  return betaJson<Draft>(`${BASE}/drafts/${encodeURIComponent(id)}`, { token });
}

/**
 * Save a new draft, or change the draft with `id`.
 *
 * @param token - Bearer token
 * @param payload - Draft body
 * @param id - Draft id when changing an opened draft
 * @returns Saved draft
 * @example
 * const _ = true;
 */
export function saveDraft(
  token: string,
  payload: DraftPayload,
  id?: string | null,
): Promise<Draft> {
  if (id) {
    return betaJson<Draft>(`${BASE}/drafts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  }
  return betaJson<Draft>(`${BASE}/drafts`, { method: 'POST', token, body: payload });
}

/**
 * Delete a draft.
 *
 * @param token - Bearer token
 * @param id - Draft id
 * @returns Nothing
 * @example
 * const _ = true;
 */
export async function deleteDraft(token: string, id: string): Promise<void> {
  await betaJson<undefined>(`${BASE}/drafts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}
