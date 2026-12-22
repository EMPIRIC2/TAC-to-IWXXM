/**
 * Live feed list helpers.
 * [Corpus: tests]
 */

import { describe, expect, it } from 'vitest';

import type { LiveFeedItem } from './liveFeedApi';
import {
  appendFeedItems,
  cleanFeedSearch,
  countNewItems,
  feedRowTime,
  formatUtcClock,
  isoClock,
  mergeFeedItems,
  readFeedUrlPresets,
} from './liveFeedRows';

const item = (id: string) => ({ id }) as LiveFeedItem;

describe('liveFeedRows', () => {
  it('merges a fresh head in front without duplicates', () => {
    const merged = mergeFeedItems([item('c'), item('b')], [item('b'), item('a')]);
    expect(merged.map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('appends an older page without duplicates', () => {
    const joined = appendFeedItems([item('c'), item('b')], [item('b'), item('a')]);
    expect(joined.map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('counts reports not on screen', () => {
    expect(countNewItems([item('d'), item('c'), item('b')], [item('b')])).toBe(2);
    expect(countNewItems([item('b')], [item('b')])).toBe(0);
  });

  it('formats UTC clock times', () => {
    const date = new Date(Date.UTC(2026, 11, 18, 8, 4, 9));
    expect(formatUtcClock(date)).toBe('08:04');
    expect(formatUtcClock(date, true)).toBe('08:04:09');
    expect(isoClock('2026-12-18T18:00:00Z')).toBe('18:00');
    expect(isoClock('not a time')).toBe('not a time');
  });

  it('keeps HH:MM row times and formats ISO row times', () => {
    expect(feedRowTime('18:04')).toBe('18:04');
    expect(feedRowTime('2026-12-18T17:40:00Z')).toBe('17:40');
  });

  it('reads station and product presets from the URL', () => {
    expect(readFeedUrlPresets('?station=ttpp&product=taf')).toEqual({
      q: 'TTPP',
      product: 'TAF',
    });
    expect(readFeedUrlPresets('')).toEqual({ q: '', product: '' });
  });

  it('L6 a missing or invalid row time is unknown, not 00:00 or the raw text', () => {
    expect(feedRowTime('')).toBeNull();
    expect(feedRowTime('not-a-date')).toBeNull();
  });

  it('M8 URL presets keep only ICAO stations and known report types', () => {
    expect(readFeedUrlPresets('?station=TTPPX&product=METARS')).toEqual({
      q: '',
      product: '',
    });
    expect(readFeedUrlPresets(`?station=${'A'.repeat(40)}`).q).toBe('');
    expect(readFeedUrlPresets('?station=T%3CP&product=speci')).toEqual({
      q: '',
      product: 'SPECI',
    });
    expect(readFeedUrlPresets('?station=1TPP').q).toBe('');
  });

  it('M8 the search keeps letters, digits and spaces, at most 32', () => {
    expect(cleanFeedSearch('TT<PP>; @x')).toBe('TTPP x');
    expect(cleanFeedSearch('A'.repeat(40))).toHaveLength(32);
  });
});
