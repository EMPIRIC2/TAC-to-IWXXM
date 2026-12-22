/**
 * Station health period line, custom range check and query.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import { describe, expect, it } from 'vitest';

import {
  overviewQuery,
  periodName,
  rangeError,
  rangeText,
  todayUtc,
  utcStamp,
} from './stationHealthPageRange';

describe('rangeText', () => {
  it('waits for a range', () => {
    expect(rangeText('custom', null)).toBe('Choose the dates · UTC');
    expect(rangeText('30d', null)).toBe('');
  });

  it('writes hour windows', () => {
    expect(
      rangeText('6h', { start: '2026-12-16T12:00:00Z', end: '2026-12-16T18:00:00Z' }),
    ).toBe('16 Dec 2026, 12:00 to 18:00 UTC');
    expect(
      rangeText('6h', { start: '2026-12-15T22:00:00Z', end: '2026-12-16T04:00:00Z' }),
    ).toBe('15 Dec 22:00 to 16 Dec 04:00 UTC');
    expect(
      rangeText('1d', { start: '2026-12-15T18:00:00Z', end: '2026-12-16T18:00:00Z' }),
    ).toBe('15 Dec 18:00 to 16 Dec 18:00 UTC');
  });

  it('writes day windows with an exclusive midnight end', () => {
    expect(
      rangeText('30d', { start: '2026-11-17T00:00:00Z', end: '2026-12-17T00:00:00Z' }),
    ).toBe('17 Nov to 16 Dec 2026 · UTC');
    expect(
      rangeText('90d', { start: '2025-11-17T00:00:00Z', end: '2026-02-16T12:00:00Z' }),
    ).toBe('17 Nov 2025 to 16 Feb 2026 · UTC');
    expect(
      rangeText('custom', {
        start: '2026-12-15T00:00:00Z',
        end: '2026-12-15T00:00:00Z',
      }),
    ).toBe('15 Dec to 15 Dec 2026 · UTC');
  });
});

describe('period helpers', () => {
  it('names periods and stamps times', () => {
    expect(periodName('custom')).toBe('Chosen dates');
    expect(periodName('90d')).toBe('Last 3 months');
    expect(utcStamp('2026-12-16T09:05:00Z')).toBe('16 Dec 2026, 09:05 UTC');
    expect(utcStamp('nope')).toBe('nope');
    expect(todayUtc(new Date('2026-12-18T23:00:00Z'))).toBe('2026-12-18');
    expect(todayUtc()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('checks the custom range', () => {
    expect(rangeError('2026-12-01', '2026-12-15')).toBeNull();
    expect(rangeError('2026-12-16', '2026-12-15')).toBe(
      'The start date must be on or before the end date.',
    );
    expect(rangeError('', '2026-12-15')).not.toBeNull();
  });

  it('builds the query', () => {
    expect(overviewQuery('30d', 'a', 'b', '')).toEqual({ window: '30d' });
    expect(overviewQuery('custom', 'a', 'b', 'taf')).toEqual({
      product: 'taf',
      from: 'a',
      to: 'b',
    });
  });
});
