/**
 * History rows: groups, summaries, purge dates, search and dates in UTC.
 * [Corpus: fr FR-088 FR-089] [Corpus: tests TC-UIR-215]
 */
import { describe, expect, it } from 'vitest';

import { sampleSession } from '@/test/workSamples';

import {
  formatDay,
  formatShortWhen,
  formatTime,
  formatWhen,
  groupOf,
  groupRows,
  purgeDateOf,
  rowSummary,
  searchRows,
  toHistoryRow,
} from './historyRows';

describe('dates', () => {
  it('formats in UTC', () => {
    expect(formatDay('2026-12-11T20:38:00Z')).toBe('11 Dec 2026');
    expect(formatTime('2026-12-11T05:07:00Z')).toBe('05:07');
    expect(formatWhen('2026-12-11T20:38:00Z')).toBe('11 Dec 2026 · 20:38');
    expect(formatShortWhen('2026-10-31T02:53:00Z')).toBe('31 Oct 02:53');
  });
});

describe('groups and rows', () => {
  it('groups by trash and status', () => {
    expect(groupOf({ status: 'failed', deleted_at: null })).toBe('attn');
    expect(groupOf({ status: 'finished', deleted_at: null })).toBe('done');
    expect(groupOf({ status: 'draft', deleted_at: null })).toBe('prog');
    expect(groupOf({ status: 'wip', deleted_at: null })).toBe('prog');
    expect(groupOf({ status: 'finished', deleted_at: '2026-12-01T00:00:00Z' })).toBe(
      'trash',
    );
  });

  it('summarises failed, draft, finished and trashed rows', () => {
    expect(rowSummary(sampleSession(), 'attn')).toEqual({
      code: 'MISSING_OBS_TIME',
      what: 'missing time',
    });
    expect(
      rowSummary(
        sampleSession({ issues: [], errors: ['All conversions failed'] }),
        'attn',
      ),
    ).toEqual({
      code: '',
      what: 'All conversions failed',
    });
    expect(rowSummary(sampleSession({ issues: [], errors: [] }), 'attn')).toEqual({
      code: '',
      what: '',
    });
    expect(
      rowSummary(
        sampleSession({ issues: [{ code: 'W', message: 'w', level: 'warning' }] }),
        'attn',
      ),
    ).toEqual({
      code: 'W',
      what: 'w',
    });
    expect(
      rowSummary(sampleSession({ issues: [{ code: 5, message: 6 }] }), 'attn'),
    ).toEqual({ code: '', what: '' });
    expect(rowSummary(sampleSession({ status: 'draft' }), 'prog').what).toBe(
      'Not converted yet',
    );
    expect(rowSummary(sampleSession({ status: 'draft' }), 'trash').what).toBe(
      'Not converted yet',
    );
    expect(
      rowSummary(sampleSession({ status: 'finished', issues: [{}] }), 'done').what,
    ).toBe('Converted · 1 note');
    expect(
      rowSummary(sampleSession({ status: 'finished', issues: [] }), 'trash').what,
    ).toBe('Converted · 0 notes');
  });

  it('dates the purge 30 days after the trash', () => {
    expect(purgeDateOf(null)).toBeNull();
    expect(purgeDateOf('2026-12-18T10:00:00Z')).toBe('17 Jan 2027');
  });

  it('builds a row with a station or the TAC fallback', () => {
    const row = toHistoryRow(sampleSession());
    expect(row).toMatchObject({
      station: 'TTPP',
      group: 'attn',
      failed: true,
      when: '11 Dec 2026 · 20:38',
      purgeDate: null,
    });
    expect(toHistoryRow(sampleSession({ manual_tac: '???' })).station).toBe('TAC');
  });

  it('searches station, text, code and note, and sorts newest first', () => {
    const rows = [
      toHistoryRow(sampleSession({ id: 'a', updated_at: '2026-12-01T00:00:00Z' })),
      toHistoryRow(
        sampleSession({
          id: 'b',
          manual_tac: 'TAF TBPB 111700Z=',
          status: 'draft',
          issues: [],
          updated_at: '2026-12-02T00:00:00Z',
        }),
      ),
      toHistoryRow(
        sampleSession({
          id: 'c',
          deleted_at: '2026-12-03T00:00:00Z',
          updated_at: '2026-12-03T00:00:00Z',
        }),
      ),
      toHistoryRow(
        sampleSession({
          id: 'd',
          status: 'finished',
          issues: [],
          updated_at: '2026-12-04T00:00:00Z',
        }),
      ),
      toHistoryRow(sampleSession({ id: 'e', updated_at: '2026-12-05T00:00:00Z' })),
    ];
    expect(searchRows(rows, '  ')).toHaveLength(5);
    expect(searchRows(rows, 'tbpb').map((r) => r.id)).toEqual(['b']);
    expect(searchRows(rows, 'missing_obs').length).toBe(3);
    const grouped = groupRows(rows);
    expect(grouped.attn.map((r) => r.id)).toEqual(['e', 'a']);
    expect(grouped.prog.map((r) => r.id)).toEqual(['b']);
    expect(grouped.done.map((r) => r.id)).toEqual(['d']);
    expect(grouped.trash.map((r) => r.id)).toEqual(['c']);
  });
});
