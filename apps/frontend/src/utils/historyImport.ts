/**
 * Clean the sessions of a history file before they are stored, so a file
 * with missing, null or wrong-type fields cannot break History or Convert.
 * Rows without a known product are dropped; other fields get safe defaults.
 * [Corpus: fr FR-089] [Corpus: api §Work sessions] (adversarial ADV-FE-01)
 */
import type { WorkSession, WorkSessionProduct, WorkSessionStatus } from '@metar/shared';

const PRODUCTS: ReadonlySet<string> = new Set<WorkSessionProduct>([
  'airmet',
  'metar',
  'sigmet',
  'speci',
  'taf',
  'vaa',
  'tca',
  'swxa',
  'vona',
]);
const STATUSES: ReadonlySet<string> = new Set<WorkSessionStatus>([
  'draft',
  'wip',
  'finished',
  'failed',
]);

type Row = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const rows = (value: unknown): Row[] =>
  Array.isArray(value) ? value.filter(isRow) : [];

/**
 * ISO time of a date value, or the fallback when it is missing or not a date.
 * @example
 * isoOr('garbage', '2026-12-18T00:00:00.000Z'); // '2026-12-18T00:00:00.000Z'
 */
function isoOr<T>(value: unknown, fallback: T): string | T {
  if (typeof value !== 'string') {
    return fallback;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? fallback : new Date(time).toISOString();
}

/**
 * One stored session from one row of a history file, or null to drop the row.
 * @param raw - Row as read from the file
 * @param now - Time used for missing dates
 * @example
 * // cleanSession({ product: 'metar' }, '2026-12-18T00:00:00.000Z')?.manual_tac; // ''
 */
export function cleanSession(raw: unknown, now: string): WorkSession | null {
  if (!isRow(raw) || !PRODUCTS.has(text(raw.product))) {
    return null;
  }
  const status = text(raw.status);
  const created = isoOr(raw.created_at, now);
  return {
    id: text(raw.id),
    user_id: text(raw.user_id),
    product: raw.product as WorkSessionProduct,
    status: STATUSES.has(status) ? (status as WorkSessionStatus) : 'draft',
    title: text(raw.title),
    manual_tac: text(raw.manual_tac),
    pending_files: rows(raw.pending_files)
      .filter(
        (file) => typeof file.name === 'string' && typeof file.content === 'string',
      )
      .map((file) => ({ name: file.name as string, content: file.content as string })),
    converted_results: rows(raw.converted_results),
    errors: Array.isArray(raw.errors)
      ? raw.errors.filter((item): item is string => typeof item === 'string')
      : [],
    issues: rows(raw.issues),
    conversion_params: isRow(raw.conversion_params) ? raw.conversion_params : {},
    kv_upload_key: typeof raw.kv_upload_key === 'string' ? raw.kv_upload_key : null,
    deleted_at: isoOr(raw.deleted_at, null),
    created_at: created,
    updated_at: isoOr(raw.updated_at, created),
  };
}

/**
 * Clean every row of a history file; rows that cannot be read are dropped.
 * @param raw - The file's sessions array
 * @param now - Time used for missing dates
 * @example
 * // cleanSessions([{ product: 'metar' }, null], new Date().toISOString()).length; // 1
 */
export function cleanSessions(raw: readonly unknown[], now: string): WorkSession[] {
  return raw
    .map((row) => cleanSession(row, now))
    .filter((row): row is WorkSession => row !== null);
}
