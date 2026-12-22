/**
 * F5 work session API client — CRUD against /api/v1/work-sessions.
 */

import type {
  WorkSession,
  WorkSessionListResponse,
  WorkSessionProduct,
  WorkSessionStatus,
  WorkSessionUpsertPayload,
} from '@metar/shared';
import { adminUrl, apiUrl } from './apiBase';

/** My METARs filter — METAR/SPECI only on unified tac_work_sessions (UJ-004). */
export const MY_METARS_PRODUCTS: WorkSessionProduct[] = ['metar', 'speci'];

/**
 * Function `authHeaders`.
 */
function authHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Function `parseJson`.
 */
async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    const detail =
      typeof error.detail === 'string' ? error.detail : response.statusText;
    throw new Error(detail || `HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

/**
 * Type `ListWorkSessionsParams`.
 * @example
 * const _ = true;
 */
export interface ListWorkSessionsParams {
  status?: WorkSessionStatus;
  /** Comma-joined by the client when multiple (e.g. My METARs). */
  product?: WorkSessionProduct | WorkSessionProduct[];
  from?: string;
  to?: string;
  include_deleted?: boolean;
  page?: number;
  limit?: number;
}

/**
 * List authenticated user's work sessions from the API.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param params - Optional filters and pagination.
 * @example
 * const _ = true;
 */
export async function listWorkSessions(
  accessToken: string,
  params: ListWorkSessionsParams = {},
): Promise<WorkSessionListResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.product) {
    const products = Array.isArray(params.product) ? params.product : [params.product];
    query.set('product', products.join(','));
  }
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.include_deleted) query.set('include_deleted', 'true');
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await fetch(apiUrl(`/work-sessions${suffix}`), {
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSessionListResponse>(response);
}

/**
 * Create a remote work session for the authenticated user.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param payload - Session fields to persist server-side.
 * @example
 * const _ = true;
 */
export async function createWorkSession(
  accessToken: string,
  payload: WorkSessionUpsertPayload,
): Promise<WorkSession> {
  const response = await fetch(apiUrl('/work-sessions'), {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  return parseJson<WorkSession>(response);
}

/**
 * Fetch one remote work session by id.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param sessionId - Session primary key.
 * @example
 * const _ = true;
 */
export async function getWorkSession(
  accessToken: string,
  sessionId: string,
): Promise<WorkSession> {
  const response = await fetch(apiUrl(`/work-sessions/${sessionId}`), {
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSession>(response);
}

/**
 * Patch an existing remote work session.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param sessionId - Session to update.
 * @param payload - Fields to merge into the session.
 * @example
 * const _ = true;
 */
export async function updateWorkSession(
  accessToken: string,
  sessionId: string,
  payload: WorkSessionUpsertPayload,
): Promise<WorkSession> {
  const response = await fetch(apiUrl(`/work-sessions/${sessionId}`), {
    method: 'PATCH',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  return parseJson<WorkSession>(response);
}

/**
 * Soft-delete a remote work session.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param sessionId - Session to mark deleted.
 * @example
 * const _ = true;
 */
export async function deleteWorkSession(
  accessToken: string,
  sessionId: string,
): Promise<WorkSession> {
  const response = await fetch(apiUrl(`/work-sessions/${sessionId}`), {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSession>(response);
}

/**
 * Restore a soft-deleted remote work session.
 *
 * @param accessToken - Bearer JWT for the current user.
 * @param sessionId - Session to undelete.
 * @example
 * const _ = true;
 */
export async function restoreWorkSession(
  accessToken: string,
  sessionId: string,
): Promise<WorkSession> {
  const response = await fetch(apiUrl(`/work-sessions/${sessionId}/restore`), {
    method: 'POST',
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSession>(response);
}

/**
 * List all users' work sessions (admin-only).
 *
 * @param accessToken - Admin Bearer JWT.
 * @param params - Optional status and pagination filters.
 * @example
 * const _ = true;
 */
export async function listAdminWorkSessions(
  accessToken: string,
  params: ListWorkSessionsParams = {},
): Promise<WorkSessionListResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await fetch(adminUrl(`/work-sessions${suffix}`), {
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSessionListResponse>(response);
}

/**
 * History file written by export and read by import, signed in or not.
 * @example
 * const _ = true;
 */
export interface WorkSessionExportDoc {
  schema: 'tac-work-sessions-export-v1';
  exported_at: string;
  sessions: WorkSession[];
}

/**
 * Delete the operator's trashed sessions for good.
 *
 * **Endpoint**: DELETE /api/v1/work-sessions/trash
 * @param accessToken - Bearer JWT
 * @returns How many sessions were deleted
 * @example
 * const _ = true;
 */
export async function emptyWorkSessionTrash(accessToken: string): Promise<number> {
  const response = await fetch(apiUrl('/work-sessions/trash'), {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  return (await parseJson<{ purged: number }>(response)).purged;
}

/**
 * Every session of the operator, trash included, as a history file.
 *
 * **Endpoint**: GET /api/v1/work-sessions/export
 * @param accessToken - Bearer JWT
 * @example
 * const _ = true;
 */
export async function exportWorkSessions(
  accessToken: string,
): Promise<WorkSessionExportDoc> {
  const response = await fetch(apiUrl('/work-sessions/export'), {
    headers: authHeaders(accessToken),
  });
  return parseJson<WorkSessionExportDoc>(response);
}

/**
 * Add the sessions of a history file to the operator's account.
 *
 * **Endpoint**: POST /api/v1/work-sessions/import
 * @param accessToken - Bearer JWT
 * @param body - History file text
 * @returns How many sessions were added
 * @example
 * const _ = true;
 */
export async function importWorkSessions(
  accessToken: string,
  body: string,
): Promise<number> {
  const response = await fetch(apiUrl('/work-sessions/import'), {
    method: 'POST',
    headers: authHeaders(accessToken),
    body,
  });
  return (await parseJson<{ imported: number }>(response)).imported;
}
