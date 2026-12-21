/**
 * How many of the operator's reports hit each rule. Signed in: the API
 * counts synced history. Guest: counted here from history in this browser.
 * A report counts once per rule, however often the rule fired in it.
 * [Corpus: api §Rule hits] [Corpus: ui-style §Rule catalogs]
 */

import { apiUrl, productApiHeaders } from './apiBase';
import { listLocalWorkSessions } from './localWorkSessionStore';

/** Most local reports read for the count. */
const MAX_LOCAL_SESSIONS = 1000;

/**
 * Issue codes in one report's stored issues, each once.
 *
 * @param issues - `issues` of a work session
 * @returns Set of codes
 * @example
 * const _ = true;
 */
export function issueCodes(issues: unknown): Set<string> {
  const codes = new Set<string>();
  if (!Array.isArray(issues)) {
    return codes;
  }
  for (const issue of issues) {
    const code =
      typeof issue === 'object' && issue !== null
        ? (issue as Record<string, unknown>).code
        : null;
    if (typeof code === 'string' && code.trim()) {
      codes.add(code.trim());
    }
  }
  return codes;
}

/**
 * Count hits over reports.
 *
 * @param sessions - Reports with their stored issues
 * @returns Code to number of reports
 * @example
 * const _ = true;
 */
export function countHits(
  sessions: { issues?: unknown; deleted_at?: string | null }[],
): Record<string, number> {
  const hits: Record<string, number> = {};
  for (const session of sessions) {
    if (session.deleted_at) {
      continue;
    }
    for (const code of issueCodes(session.issues)) {
      hits[code] = (hits[code] ?? 0) + 1;
    }
  }
  return hits;
}

/**
 * Hits for the operator.
 *
 * @param accessToken - Bearer token when signed in
 * @returns Code to number of reports; empty when nothing can be read
 * @example
 * const _ = true;
 */
export async function loadRuleHits(
  accessToken?: string,
): Promise<Record<string, number>> {
  try {
    if (accessToken) {
      const response = await fetch(apiUrl('/rule-hits'), {
        headers: productApiHeaders({ Authorization: `Bearer ${accessToken}` }),
      });
      if (!response.ok) {
        return {};
      }
      const body = (await response.json()) as { hits?: Record<string, number> };
      return body.hits ?? {};
    }
    const local = await listLocalWorkSessions({ limit: MAX_LOCAL_SESSIONS });
    return countHits(local.items);
  } catch {
    return {};
  }
}
