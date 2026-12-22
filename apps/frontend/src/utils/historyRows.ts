/**
 * History rows and groups: Needs attention, In progress, Finished, Trash.
 * [Corpus: fr FR-088 FR-089] [Corpus: ui-style §History]
 */
import type { WorkSession } from '@metar/shared';

import { LOCAL_TRASH_RETENTION_DAYS } from './localWorkSessionStore';
import { stationOf } from './historyBackend';
import { WORK_COPY } from './workPagesCopy';

/** History group ids, in page order. */
export const HISTORY_GROUPS = ['attn', 'prog', 'done', 'trash'] as const;
/**
 * One History group.
 * @example
 * const group = 'attn';
 */
export type HistoryGroupId = (typeof HISTORY_GROUPS)[number];

/**
 * One History row.
 * @example
 * const row = { id: 's1', group: 'done', station: 'TTPP', failed: false };
 */
export interface HistoryRow {
  id: string;
  group: HistoryGroupId;
  station: string;
  when: string;
  updatedAt: string;
  code: string;
  what: string;
  tac: string;
  failed: boolean;
  /** Date the trash purge deletes the row, for trashed rows. */
  purgeDate: string | null;
  session: WorkSession;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * `11 Dec 2026` in UTC.
 * @example
 * // formatDay('2026-12-11T20:38:00Z');
 */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * `20:38` in UTC.
 * @example
 * // formatTime('2026-12-11T20:38:00Z');
 */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

/**
 * `11 Dec 2026 · 20:38` in UTC.
 * @example
 * // formatWhen('2026-12-11T20:38:00Z');
 */
export function formatWhen(iso: string): string {
  return `${formatDay(iso)} · ${formatTime(iso)}`;
}

/**
 * Short form for Recent: `11 Dec 20:38`.
 * @example
 * // formatShortWhen('2026-12-11T20:38:00Z');
 */
export function formatShortWhen(iso: string): string {
  const day = formatDay(iso).split(' ');
  return `${day[0]} ${day[1]} ${formatTime(iso)}`;
}

/**
 * Group a session belongs to.
 * @example
 * // groupOf(session);
 */
export function groupOf(
  session: Pick<WorkSession, 'status' | 'deleted_at'>,
): HistoryGroupId {
  if (session.deleted_at) {
    return 'trash';
  }
  if (session.status === 'failed') {
    return 'attn';
  }
  return session.status === 'finished' ? 'done' : 'prog';
}

/** First error note of a session: the stop point, else the first error. */
function firstError(session: WorkSession): { code: string; what: string } {
  const issues = session.issues as Array<{
    code?: unknown;
    message?: unknown;
    level?: unknown;
  }>;
  const hit = issues.find((issue) => issue.level === 'error') ?? issues[0];
  const code = typeof hit?.code === 'string' ? hit.code : '';
  const what =
    typeof hit?.message === 'string' ? hit.message : (session.errors[0] ?? '');
  return { code, what };
}

/**
 * What a row says beside its station.
 * @example
 * // rowSummary(session, 'prog');
 */
export function rowSummary(
  session: WorkSession,
  group: HistoryGroupId,
): { code: string; what: string } {
  if (session.status === 'failed') {
    return firstError(session);
  }
  if (group === 'prog' || (group === 'trash' && session.status !== 'finished')) {
    return { code: '', what: WORK_COPY.notConvertedYet };
  }
  const notes = session.issues.length;
  return { code: '', what: `Converted · ${notes} ${notes === 1 ? 'note' : 'notes'}` };
}

/**
 * Purge date of a trashed session.
 * @example
 * // purgeDateOf('2026-12-01T00:00:00Z');
 */
export function purgeDateOf(deletedAt: string | null): string | null {
  if (!deletedAt) {
    return null;
  }
  const day = 24 * 60 * 60 * 1000;
  return formatDay(
    new Date(
      new Date(deletedAt).getTime() + LOCAL_TRASH_RETENTION_DAYS * day,
    ).toISOString(),
  );
}

/**
 * History row of a session.
 * @example
 * // toHistoryRow(session);
 */
export function toHistoryRow(session: WorkSession): HistoryRow {
  const group = groupOf(session);
  const { code, what } = rowSummary(session, group);
  return {
    id: session.id,
    group,
    station: stationOf(session.manual_tac) || WORK_COPY.stationFallback,
    when: formatWhen(session.updated_at),
    updatedAt: session.updated_at,
    code,
    what,
    tac: session.manual_tac,
    failed: session.status === 'failed',
    purgeDate: purgeDateOf(session.deleted_at),
    session,
  };
}

/**
 * Rows that match a search: station, report text, rule code or note.
 * @param rows - Rows
 * @param query - Search text
 * @example
 * // searchRows(rows, 'TTPP');
 */
export function searchRows(rows: HistoryRow[], query: string): HistoryRow[] {
  const needle = query.trim().toUpperCase();
  if (!needle) {
    return rows;
  }
  return rows.filter((row) =>
    [row.station, row.tac, row.code, row.what].some((field) =>
      field.toUpperCase().includes(needle),
    ),
  );
}

/**
 * Rows newest first, by group.
 * @example
 * // groupRows(rows).attn;
 */
export function groupRows(rows: HistoryRow[]): Record<HistoryGroupId, HistoryRow[]> {
  const out: Record<HistoryGroupId, HistoryRow[]> = {
    attn: [],
    prog: [],
    done: [],
    trash: [],
  };
  const sorted = [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const row of sorted) {
    out[row.group].push(row);
  }
  return out;
}
