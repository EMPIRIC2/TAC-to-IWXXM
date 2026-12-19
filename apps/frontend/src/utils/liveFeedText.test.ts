/**
 * Live feed sentence builders, in the design's wording.
 * [Corpus: tests] [Corpus: ui-style]
 */

import { describe, expect, it } from 'vitest';

import type { LiveFeedItem, LiveFeedResponse } from './liveFeedApi';
import {
  delayAmount,
  feedDelay,
  feedFooter,
  feedLiveText,
  feedNote,
  feedResultLook,
  feedTabs,
  feedVerdict,
  fillCopy,
  plural,
} from './liveFeedText';

function makeItem(over: Partial<LiveFeedItem> = {}): LiveFeedItem {
  return {
    id: '1',
    time: '18:04',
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

function makeData(over: Partial<LiveFeedResponse> = {}): LiveFeedResponse {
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
    counts: { all: 10, err: 1, warn: 2, late: 1 },
    total: 10,
    items: [],
    ...over,
  };
}

describe('fillCopy and plural', () => {
  it('fills known slots and keeps unknown ones', () => {
    expect(fillCopy('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('picks the one or many form', () => {
    expect(plural(1, 'one', '{n} many')).toBe('one');
    expect(plural(3, 'one', '{n} many')).toBe('3 many');
  });
});

describe('feedResultLook', () => {
  it('describes each result with a mark and a colour', () => {
    expect(feedResultLook(makeItem())).toMatchObject({ text: 'Converted', mark: '✓' });
    expect(
      feedResultLook(makeItem({ result: 'warn', warning_count: 1 })),
    ).toMatchObject({ text: '1 warning', mark: '▲', fg: 'bp-fg-warn' });
    expect(
      feedResultLook(makeItem({ result: 'warn', warning_count: 0, issues: ['a', 'b'] }))
        .text,
    ).toBe('2 warnings');
    expect(feedResultLook(makeItem({ result: 'err' }))).toMatchObject({
      text: 'Error',
      mark: '✕',
      fg: 'bp-fg-bad',
    });
  });
});

describe('feedNote', () => {
  it('says converted with no notes', () => {
    expect(feedNote(makeItem())).toBe('Converted with no notes.');
  });

  it('lists warnings in lower case after the colon', () => {
    const item = makeItem({
      result: 'warn',
      warning_count: 1,
      issues: ['Remark not parsed and kept as text.'],
    });
    expect(feedNote(item)).toBe(
      'Converted. 1 warning: remark not parsed and kept as text.',
    );
  });

  it('keeps codes and joins several warnings', () => {
    const item = makeItem({
      result: 'warn',
      warning_count: 2,
      issues: ['RMK not parsed', 'x', ' '],
    });
    expect(feedNote(item)).toBe('Converted. 2 warnings: RMK not parsed; x.');
  });

  it('gives only the count when warnings have no text', () => {
    expect(feedNote(makeItem({ result: 'warn', warning_count: 2 }))).toBe(
      'Converted. 2 warnings.',
    );
  });

  it('states why a report was not converted', () => {
    const item = makeItem({
      result: 'err',
      issues: ['Wind group 100018G30KT is not in a recognised format.'],
    });
    expect(feedNote(item)).toBe(
      'Not converted. Wind group 100018G30KT is not in a recognised format.',
    );
    expect(feedNote(makeItem({ result: 'err' }))).toBe('Not converted.');
  });

  it('adds the window sentence to late reports', () => {
    expect(feedNote(makeItem({ late: true }))).toBe(
      'Converted with no notes. Received outside the on-time window.',
    );
    expect(
      feedNote(makeItem({ late: true, delay_basis: 'validity', result: 'err' })),
    ).toBe('Not converted. Received outside the on-time window.');
    expect(feedNote(makeItem({ late: true, result: 'warn', warning_count: 1 }))).toBe(
      'Converted. 1 warning. Received outside the on-time window.',
    );
  });
});

describe('feedDelay', () => {
  it('measures from the observation time', () => {
    expect(feedDelay(makeItem())).toBe(
      'Received 4 minutes after observation time (window: up to 6 minutes after)',
    );
    expect(feedDelay(makeItem({ delay_minutes: 1 }))).toBe(
      'Received 1 minute after observation time (window: up to 6 minutes after)',
    );
    expect(feedDelay(makeItem({ delay_minutes: -2 }))).toBe(
      'Received 2 minutes before observation time (window: up to 6 minutes after)',
    );
  });

  it('measures from the validity start', () => {
    expect(feedDelay(makeItem({ delay_basis: 'validity', delay_minutes: -20 }))).toBe(
      'Received 20 minutes before validity starts (window: 30 to 60 minutes before)',
    );
    expect(feedDelay(makeItem({ delay_basis: 'validity', delay_minutes: 5 }))).toBe(
      'Received 5 minutes after validity starts (window: 30 to 60 minutes before)',
    );
  });

  it('says when the timing is not known or has no window', () => {
    expect(feedDelay(makeItem({ received_at: null }))).toMatch(/not known/);
    expect(feedDelay(makeItem({ delay_minutes: null }))).toMatch(/not known/);
    expect(feedDelay(makeItem({ delay_basis: null }))).toBe(
      'No timing window applies to this report type.',
    );
  });
});

describe('feedLiveText', () => {
  it('says live with the update time, or paused with the waiting count', () => {
    const at = new Date(Date.UTC(2026, 11, 18, 18, 4, 10));
    expect(feedLiveText(false, 0, at)).toBe('Live · updated 18:04:10');
    expect(feedLiveText(false, 0, null)).toBe('Live');
    expect(feedLiveText(true, 3, at)).toBe('Paused · 3 new reports waiting');
    expect(feedLiveText(true, 1, at)).toBe('Paused · 1 new report waiting');
    expect(feedLiveText(true, 0, at)).toBe('Paused · no new reports yet');
  });
});

describe('feedVerdict', () => {
  it('reports errors in the last hour', () => {
    expect(feedVerdict(makeData())).toEqual({
      tone: 'bad',
      head: 'Last hour: 46 reports from 12 stations. 1 error',
      sub: '1 received late · 2 with warnings',
      showErrors: true,
    });
    expect(
      feedVerdict(
        makeData({
          last_hour: {
            reports: 1,
            stations: 1,
            errors: 2,
            warnings: 0,
            late: 0,
            capped: false,
          },
        }),
      ).head,
    ).toBe('Last hour: 1 report from 1 station. 2 errors');
  });

  it('reports no errors', () => {
    const verdict = feedVerdict(
      makeData({
        last_hour: {
          reports: 46,
          stations: 12,
          errors: 0,
          warnings: 0,
          late: 1,
          capped: false,
        },
      }),
    );
    expect(verdict).toEqual({
      tone: 'ok',
      head: 'Last hour: 46 reports from 12 stations. No errors',
      sub: '1 received late',
      showErrors: false,
    });
  });

  it('warns when the snapshot is old', () => {
    expect(feedVerdict(makeData({ stale: true, age_seconds: 1860 }))).toEqual({
      tone: 'warn',
      head: 'The feed has not updated for 31 min',
      sub: 'Last snapshot 18:00 UTC. The reports below can be out of date.',
      showErrors: false,
    });
    expect(feedVerdict(makeData({ stale: true, age_seconds: null })).head).toBe(
      'The feed has not updated for 0 min',
    );
  });

  it('says no evaluation ran yet', () => {
    expect(feedVerdict(makeData({ computed_at: null }))).toEqual({
      tone: 'neutral',
      head: 'No evaluation has run yet',
      sub: 'Reports show here after the first 15-minute evaluation.',
      showErrors: false,
    });
  });
});

describe('feedTabs', () => {
  it('labels tabs with counts, zero before data', () => {
    expect(feedTabs(makeData()).map((t) => t.label)).toEqual([
      'All',
      'Errors (1)',
      'Warnings (2)',
      'Late (1)',
    ]);
    expect(feedTabs(null).map((t) => t.label)).toEqual([
      'All',
      'Errors (0)',
      'Warnings (0)',
      'Late (0)',
    ]);
  });
});

describe('feedFooter', () => {
  it('states the source, snapshot, age and retention', () => {
    expect(feedFooter(makeData())).toBe(
      'Updated from the 15-minute evaluation. Snapshot 18:00 UTC, 4 min old · open a row for the report text and timing · keeps the last 24 hours. Late means this app received the report after the window; times come from the Aviation Weather Center pull.',
    );
  });

  it('handles a new snapshot, an unknown age and one hour', () => {
    expect(feedFooter(makeData({ age_seconds: 20, retention_hours: 1 }))).toBe(
      'Updated from the 15-minute evaluation. Snapshot 18:00 UTC, less than 1 min old · open a row for the report text and timing · keeps the last 1 hour. Late means this app received the report after the window; times come from the Aviation Weather Center pull.',
    );
    expect(feedFooter(makeData({ age_seconds: null }))).toMatch(
      /Snapshot 18:00 UTC · open/,
    );
  });

  it('keeps the to-do marker when retention is unknown, and says when none ran', () => {
    expect(feedFooter(makeData({ computed_at: null, retention_hours: 0 }))).toBe(
      'No evaluation has run yet · open a row for the report text and timing · [confirm how far back the feed keeps reports]. Late means this app received the report after the window; times come from the Aviation Weather Center pull.',
    );
    expect(feedFooter(makeData({ retention_hours: Number.NaN }))).toMatch(/\[confirm/);
  });
});

describe('review findings', () => {
  it('L8 capped totals say at least N reports', () => {
    const data = makeData({
      last_hour: {
        reports: 500,
        stations: 80,
        errors: 0,
        warnings: 0,
        late: 0,
        capped: true,
      },
    });
    expect(feedVerdict(data).head).toBe(
      'Last hour: at least 500 reports from 80 stations. No errors',
    );
  });

  it('L7 the live status says Not updating while the last poll failed', () => {
    const at = new Date(Date.UTC(2026, 11, 18, 18, 4, 10));
    expect(feedLiveText(false, 0, at, true)).toBe('Not updating');
    expect(feedLiveText(true, 3, at, true)).toBe('Not updating');
  });

  it('Lead-7 a late row never shows a rounded delay inside its window', () => {
    expect(delayAmount(6.04, true, 'observation')).toBe(6.1);
    expect(delayAmount(6.3, false, 'observation')).toBe(6);
    expect(delayAmount(18, true, 'observation')).toBe(18);
    expect(delayAmount(-29.96, true, 'validity')).toBe(29.9);
    expect(delayAmount(-60.04, true, 'validity')).toBe(60.1);
    expect(delayAmount(-45, true, 'validity')).toBe(45);
    expect(
      feedDelay(
        makeItem({ late: true, delay_minutes: 6.04, delay_basis: 'observation' }),
      ),
    ).toContain('Received 6.1 minutes after observation time');
  });
});
