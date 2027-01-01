/**
 * History storage: browser store for guests (30-day trash, purge, empty trash,
 * export and import) and the account for signed-in operators.
 * [Corpus: fr FR-088 FR-089] [Corpus: api §Work sessions] [Corpus: tests TC-UIR-216]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/test/workApiFake';
import { sampleReport, sampleSession } from '@/test/workSamples';
import {
  HistoryFileError,
  draftPayload,
  historyBackend,
  parseHistoryFile,
  reportPayload,
  sessionProduct,
  sessionTitle,
  stationOf,
} from './historyBackend';
import {
  EXPORT_SCHEMA_ID,
  LOCAL_TRASH_RETENTION_DAYS,
  clearLocalWorkSessions,
  listLocalWorkSessions,
  purgeExpiredLocalTrash,
  purgeLocalTrash,
  resetLocalWorkSessionDbCache,
} from './localWorkSessionStore';
import {
  emptyWorkSessionTrash,
  exportWorkSessions,
  importWorkSessions,
} from './workSessionApi';

beforeEach(async () => {
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('report and draft payloads', () => {
  it('names stations, titles and products', () => {
    expect(stationOf('METAR COR TTPP 111800Z=')).toBe('TTPP');
    expect(stationOf('taf amd tbpb 111700z')).toBe('TBPB');
    expect(stationOf('WSAZ31 LPMG 080225\nLPPO SIGMET T01')).toBe('LPPO');
    expect(stationOf('VA ADVISORY')).toBe('');
    expect(sessionTitle('METAR TTPP 111800Z=', 'METAR')).toBe('METAR TTPP');
    expect(sessionTitle('???', 'VONA')).toBe('VONA');
    expect(sessionProduct('TAF')).toBe('taf');
    expect(sessionProduct('VONA')).toBe('vona');
    expect(sessionProduct('OTHER')).toBe('sigmet');
  });

  it('builds draft and report payloads', () => {
    expect(draftPayload('METAR TTPP', 'METAR')).toEqual({
      product: 'metar',
      status: 'draft',
      title: 'METAR TTPP',
      manual_tac: 'METAR TTPP',
    });
    const done = reportPayload(
      sampleReport('a', { notes: [{ code: 'N', message: 'n', level: 'info' }] }),
    );
    expect(done.status).toBe('finished');
    expect(done.converted_results).toEqual([
      {
        name: 'METARTTP.xml',
        content: '<iwxxm:METAR/>',
        tac_input: 'METAR TTPP 111800Z=',
      },
    ]);
    expect(done.issues).toEqual([{ code: 'N', message: 'n', level: 'info' }]);
    const failed = reportPayload(
      sampleReport('b', {
        outcome: 'failed',
        xml: null,
        failure: 'All conversions failed',
        stop: {
          code: 'X',
          message: 'm',
          groupIndex: 1,
          groupCount: 2,
          groupRole: 'report',
          token: 'A',
          start: 0,
          end: 1,
          fixHint: 'f',
          uncheckedGroups: 1,
        },
      }),
    );
    expect(failed.status).toBe('failed');
    expect(failed.errors).toEqual(['All conversions failed']);
    expect(failed.converted_results).toEqual([]);
    expect(failed.issues?.[0]).toMatchObject({ code: 'X', level: 'error', stop: true });
  });
});

describe('history files', () => {
  it('accepts a history file and refuses others', () => {
    expect(
      parseHistoryFile(
        JSON.stringify({ schema: EXPORT_SCHEMA_ID, sessions: [{ product: 'metar' }] }),
      ).sessions,
    ).toHaveLength(1);
    expect(() => parseHistoryFile('{')).toThrow(HistoryFileError);
    expect(() => parseHistoryFile('null')).toThrow(HistoryFileError);
    expect(() =>
      parseHistoryFile(JSON.stringify({ schema: 'other', sessions: [] })),
    ).toThrow(HistoryFileError);
    expect(() =>
      parseHistoryFile(JSON.stringify({ schema: EXPORT_SCHEMA_ID, sessions: [1] })),
    ).toThrow(HistoryFileError);
    expect(() =>
      parseHistoryFile(JSON.stringify({ schema: EXPORT_SCHEMA_ID, sessions: [null] })),
    ).toThrow(HistoryFileError);
    try {
      parseHistoryFile('x'.repeat(5 * 1024 * 1024 + 1));
    } catch (error) {
      expect((error as HistoryFileError).reason).toBe('too-large');
    }
  });
});

describe('browser history (guest)', () => {
  it('saves, trashes, restores, purges after 30 days, empties, exports and imports', async () => {
    const backend = historyBackend(undefined);
    expect(backend.signedIn).toBe(false);
    const draft = await backend.save(draftPayload('METAR TTPP', 'METAR'), null);
    const updated = await backend.save(reportPayload(sampleReport('r')), draft.id);
    expect(updated.status).toBe('finished');
    await backend.trash(draft.id);
    expect((await backend.list())[0]!.deleted_at).not.toBeNull();
    await backend.restore(draft.id);
    expect((await backend.list())[0]!.deleted_at).toBeNull();

    const exported = await backend.exportDoc();
    expect(exported.schema).toBe(EXPORT_SCHEMA_ID);
    const imported = await backend.importText(
      JSON.stringify({
        ...exported,
        sessions: [...exported.sessions, { ...sampleSession({ status: 'wip' }) }],
      }),
    );
    expect(imported).toBe(2);
    const all = await backend.list();
    expect(all).toHaveLength(3);
    expect(all.every((s) => s.status !== 'wip')).toBe(true);

    await backend.trash(all[0]!.id);
    await backend.trash(all[1]!.id);
    expect(await backend.emptyTrash()).toBe(2);
    expect(await backend.list()).toHaveLength(1);
  });

  it('purges only trash older than 30 days when History loads', async () => {
    const backend = historyBackend(undefined);
    const old = await backend.save(draftPayload('METAR OLD', 'METAR'), null);
    const recent = await backend.save(draftPayload('METAR NEW', 'METAR'), null);
    await backend.trash(old.id);
    await backend.trash(recent.id);
    const day = 24 * 60 * 60 * 1000;
    const future = new Date(Date.now() + (LOCAL_TRASH_RETENTION_DAYS + 1) * day);
    expect(await purgeExpiredLocalTrash(new Date())).toBe(0);
    expect(await purgeLocalTrash(new Date(Date.now() - day))).toBe(0);
    expect(await purgeExpiredLocalTrash(future)).toBe(2);
    expect((await listLocalWorkSessions({ include_deleted: true })).items).toHaveLength(
      0,
    );
  });
});

describe('account history (signed in)', () => {
  it('pages the list, saves, trashes, restores, empties, exports and imports with the token', async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const session = sampleSession();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url.includes('/work-sessions?')) {
          const page = Number(new URL(url).searchParams.get('page'));
          return jsonResponse({
            items: page === 1 ? [session] : [{ ...session, id: 's2' }],
            total: 2,
            page,
            limit: 100,
          });
        }
        if (url.endsWith('/work-sessions/trash')) return jsonResponse({ purged: 4 });
        if (url.endsWith('/work-sessions/export'))
          return jsonResponse({
            schema: EXPORT_SCHEMA_ID,
            exported_at: 'x',
            sessions: [],
          });
        if (url.endsWith('/work-sessions/import')) return jsonResponse({ imported: 1 });
        return jsonResponse(session);
      }),
    );
    const backend = historyBackend('jwt');
    expect(backend.signedIn).toBe(true);
    expect((await backend.list()).map((s) => s.id)).toEqual(['s1', 's2']);
    await backend.save(draftPayload('METAR', 'METAR'), null);
    await backend.save(draftPayload('METAR', 'METAR'), 's1');
    await backend.trash('s1');
    await backend.restore('s1');
    expect(await backend.emptyTrash()).toBe(4);
    expect((await backend.exportDoc()).schema).toBe(EXPORT_SCHEMA_ID);
    expect(
      await backend.importText(
        JSON.stringify({ schema: EXPORT_SCHEMA_ID, sessions: [{ product: 'metar' }] }),
      ),
    ).toBe(1);
    await expect(backend.importText('nope')).rejects.toBeInstanceOf(HistoryFileError);
    expect(
      calls.every(
        ([, init]) =>
          (init?.headers as Record<string, string>).Authorization === 'Bearer jwt',
      ),
    ).toBe(true);
    expect(calls.find(([url]) => url.endsWith('/import'))?.[1]?.method).toBe('POST');
  });

  it('stops paging on an empty page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ items: [], total: 9, page: 1, limit: 100 })),
    );
    expect(await historyBackend('jwt').list()).toEqual([]);
  });

  it('reports API errors from the new routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Not a history file: sessions' }, 422)),
    );
    await expect(importWorkSessions('t', '{}')).rejects.toThrow(
      'Not a history file: sessions',
    );
    await expect(emptyWorkSessionTrash('t')).rejects.toThrow();
    await expect(exportWorkSessions('t')).rejects.toThrow();
  });
});
