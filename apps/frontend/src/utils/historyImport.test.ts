/**
 * History file rows are cleaned before they are stored (adversarial ADV-FE-01).
 * [Corpus: fr FR-089] [Corpus: tests TC-UIR-203]
 */
import { describe, expect, it } from 'vitest';

import { EXPORT_SCHEMA_ID } from './localWorkSessionStore';
import { HistoryFileError, parseHistoryFile } from './historyBackend';
import { cleanSession, cleanSessions } from './historyImport';
import { groupRows, toHistoryRow } from './historyRows';

const NOW = '2026-12-18T12:00:00.000Z';

describe('cleanSession', () => {
  it('fills every missing field of a product-only row', () => {
    expect(cleanSession({ product: 'metar' }, NOW)).toEqual({
      id: '',
      user_id: '',
      product: 'metar',
      status: 'draft',
      title: '',
      manual_tac: '',
      pending_files: [],
      converted_results: [],
      errors: [],
      issues: [],
      conversion_params: {},
      kv_upload_key: null,
      deleted_at: null,
      created_at: NOW,
      updated_at: NOW,
    });
  });

  it('replaces null and wrong-type fields and drops bad list items', () => {
    const row = cleanSession(
      {
        id: 'a',
        user_id: 'u',
        product: 'taf',
        status: 'finished',
        title: 7,
        manual_tac: null,
        pending_files: [{ name: 'a.txt', content: 'TAF' }, { name: 1 }, 'x'],
        converted_results: [{ ok: true }, null],
        errors: ['e', 3],
        issues: null,
        conversion_params: [1],
        kv_upload_key: 'k',
        deleted_at: 'garbage',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: 'garbage',
      },
      NOW,
    );
    expect(row).toMatchObject({
      status: 'finished',
      title: '',
      manual_tac: '',
      pending_files: [{ name: 'a.txt', content: 'TAF' }],
      converted_results: [{ ok: true }],
      errors: ['e'],
      issues: [],
      conversion_params: {},
      kv_upload_key: 'k',
      deleted_at: null,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    });
  });

  it('keeps a valid trash date and a kept params object', () => {
    const row = cleanSession(
      {
        product: 'sigmet',
        status: 'nonsense',
        deleted_at: '2026-12-10T00:00:00Z',
        conversion_params: { a: 1 },
        errors: 'x',
      },
      NOW,
    );
    expect(row?.status).toBe('draft');
    expect(row?.deleted_at).toBe('2026-12-10T00:00:00.000Z');
    expect(row?.conversion_params).toEqual({ a: 1 });
    expect(row?.errors).toEqual([]);
  });

  it('drops rows with no known product', () => {
    expect(cleanSession(null, NOW)).toBeNull();
    expect(cleanSession([], NOW)).toBeNull();
    expect(cleanSession({ product: 'weather' }, NOW)).toBeNull();
    expect(cleanSessions([{ product: 'metar' }, 1, { product: 2 }], NOW)).toHaveLength(
      1,
    );
  });
});

describe('parseHistoryFile with incomplete rows', () => {
  const file = (sessions: unknown[], extra: Record<string, unknown> = {}) =>
    JSON.stringify({ schema: EXPORT_SCHEMA_ID, sessions, ...extra });

  it('turns the adversarial files into rows History can show', () => {
    const doc = parseHistoryFile(
      file([
        { product: 'metar' },
        {
          product: 'metar',
          manual_tac: null,
          issues: null,
          errors: null,
          updated_at: null,
        },
        { product: 'metar', manual_tac: 'METAR TTPP', updated_at: 'garbage' },
      ]),
    );
    expect(doc.sessions).toHaveLength(3);
    expect(typeof doc.exported_at).toBe('string');
    const rows = doc.sessions.map(toHistoryRow);
    expect(() => groupRows(rows)).not.toThrow();
  });

  it('keeps the file date and refuses a file where no row can be read', () => {
    expect(parseHistoryFile(file([], { exported_at: 'then' })).exported_at).toBe(
      'then',
    );
    expect(() => parseHistoryFile(file([{ product: 'weather' }]))).toThrow(
      HistoryFileError,
    );
  });
});
