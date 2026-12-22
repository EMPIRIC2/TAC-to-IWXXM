/**
 * Test data for the Live feed page tests, shaped like the design's sample
 * rows. [Corpus: tests]
 */

import type { LiveFeedItem, LiveFeedResponse } from '@/utils/liveFeedApi';

/**
 * One feed report with overrides.
 *
 * @param over - Fields to change
 * @returns Report
 * @example
 * const _ = true;
 */
export function feedItem(over: Partial<LiveFeedItem> = {}): LiveFeedItem {
  return {
    id: 'r1',
    time: '2026-12-18T18:04:00Z',
    observed_at: '2026-12-18T18:00:00Z',
    received_at: '2026-12-18T18:04:00Z',
    station: 'TTPP',
    place: 'Piarco, Trinidad and Tobago',
    product: 'METAR',
    tac: 'METAR TTPP 181800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=',
    result: 'ok',
    warning_count: 0,
    late: false,
    delay_minutes: 4,
    delay_basis: 'observation',
    issues: [],
    ...over,
  };
}

/**
 * Ten reports like the design: one warning row, one late row, one error
 * row (eighth) and a TAF.
 *
 * @param prefix - Id prefix
 * @returns Reports, newest first
 * @example
 * const _ = true;
 */
export function feedItems(prefix = 'r'): LiveFeedItem[] {
  const special: Record<number, Partial<LiveFeedItem>> = {
    2: {
      result: 'warn',
      warning_count: 1,
      issues: ['Remark not parsed and kept as text.'],
    },
    6: { late: true, delay_minutes: 18, place: null },
    7: {
      product: 'SPECI',
      result: 'err',
      issues: ['Wind group 100018G30KT is not in a recognised format.'],
    },
    8: { product: 'TAF', delay_basis: 'validity', delay_minutes: -20 },
  };
  return Array.from({ length: 10 }, (_, i) =>
    feedItem({
      id: `${prefix}${i}`,
      station: `TS${String(i).padStart(2, '0')}`,
      ...special[i],
    }),
  );
}

/**
 * One feed answer with overrides.
 *
 * @param over - Fields to change
 * @returns Feed answer
 * @example
 * const _ = true;
 */
export function feedResponse(over: Partial<LiveFeedResponse> = {}): LiveFeedResponse {
  const items = over.items ?? feedItems();
  return {
    computed_at: '2026-12-18T18:00:00Z',
    age_seconds: 240,
    interval_seconds: 900,
    stale: false,
    retention_hours: 24,
    last_hour: {
      reports: 46,
      stations: 12,
      errors: 1,
      warnings: 2,
      late: 1,
      capped: false,
    },
    counts: { all: items.length, err: 1, warn: 1, late: 1 },
    total: items.length,
    items,
    ...over,
  };
}
