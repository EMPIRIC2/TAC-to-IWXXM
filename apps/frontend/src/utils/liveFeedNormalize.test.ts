/**
 * Live feed answers with odd JSON become safe answers (finding M10).
 * [Corpus: tests] [Corpus: api]
 */

import { describe, expect, it } from 'vitest';

import { asRecord, normalizeFeedItem, normalizeLiveFeed } from './liveFeedNormalize';

describe('M10 normalise the live feed answer', () => {
  it('M10 top-level null and non-objects give an empty, never-run answer', () => {
    for (const raw of [null, 'text', [1, 2], 5]) {
      const data = normalizeLiveFeed(raw);
      expect(data.computed_at).toBeNull();
      expect(data.age_seconds).toBeNull();
      expect(data.stale).toBe(false);
      expect(data.retention_hours).toBe(0);
      expect(data.total).toBe(0);
      expect(data.items).toEqual([]);
    }
    expect(asRecord(null)).toEqual({});
  });

  it('M10 keeps good values and fixes bad ones', () => {
    const data = normalizeLiveFeed({
      computed_at: '2026-12-18T18:00:00Z',
      age_seconds: 60,
      interval_seconds: -5,
      stale: true,
      retention_hours: -1,
      last_hour: {
        reports: 3,
        stations: '2',
        errors: Number.NaN,
        warnings: 1,
        late: 0,
        capped: true,
      },
      counts: { all: 3, err: 1, warn: null, late: 0 },
      total: 7,
      items: [null, { id: 'a', time: null, station: null, result: 'ok' }],
    });
    expect(data.interval_seconds).toBe(900);
    expect(data.stale).toBe(true);
    expect(data.retention_hours).toBe(0);
    expect(data.last_hour).toEqual({
      reports: 3,
      stations: 0,
      errors: 0,
      warnings: 1,
      late: 0,
      capped: true,
    });
    expect(data.counts).toEqual({ all: 3, err: 1, warn: 0, late: 0 });
    expect(data.total).toBe(7);
    expect(data.items).toHaveLength(2);
    expect(data.items[0]?.id).toBe('|||0');
    expect(data.items[1]).toMatchObject({ id: 'a', time: '', station: '' });
    expect(normalizeLiveFeed({ interval_seconds: 600 }).interval_seconds).toBe(600);
  });

  it('M10 a report gets a value for every field', () => {
    expect(normalizeFeedItem(undefined, 3)).toEqual({
      id: '|||3',
      time: '',
      observed_at: '',
      received_at: null,
      station: '',
      place: null,
      product: '',
      tac: '',
      result: 'warn',
      warning_count: 0,
      late: null,
      delay_minutes: null,
      delay_basis: null,
      issues: [],
    });
    const full = normalizeFeedItem(
      {
        id: 'x',
        time: '18:04',
        observed_at: '2026-12-18T18:00:00Z',
        received_at: '2026-12-18T18:04:00Z',
        station: 'TTPP',
        place: 'Piarco',
        product: 'TAF',
        tac: 'TAF TTPP',
        result: 'err',
        warning_count: 2,
        late: true,
        delay_minutes: -20,
        delay_basis: 'validity',
        issues: ['One.', 4, null, 'Two.'],
      },
      0,
    );
    expect(full).toMatchObject({
      result: 'err',
      late: true,
      delay_basis: 'validity',
      delay_minutes: -20,
      issues: ['One.', 'Two.'],
    });
    expect(normalizeFeedItem({ delay_basis: 'observation' }, 0).delay_basis).toBe(
      'observation',
    );
    expect(normalizeFeedItem({ result: 'ok' }, 0).result).toBe('ok');
  });
});
