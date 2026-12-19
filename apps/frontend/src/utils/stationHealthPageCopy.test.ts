/**
 * Station health copy: slots, to-do notes, catalog guard.
 * [Corpus: tests] [Corpus: doc-standards]
 */
import { describe, expect, it } from 'vitest';

import { confirmNote, fill, STATION_HEALTH_PAGE_COPY } from './stationHealthPageCopy';
import { copyEntries } from './stationHealthPageCopyForms';

describe('copy helpers', () => {
  it('fills slots and keeps unknown ones', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('brackets to-do notes', () => {
    expect(confirmNote('Confirm CAR', false)).toBe(' [confirm CAR]');
    expect(confirmNote('confirm CAR', true)).toBe(' [Confirm CAR]');
    expect(confirmNote('  ', true)).toBe('');
  });

  it('flattens nested copy', () => {
    expect(copyEntries('p', { a: 'x', b: ['y'] })).toEqual([
      { id: 'p.a', text: 'x' },
      { id: 'p.b.0', text: 'y' },
    ]);
  });
});

describe('catalog', () => {
  it('has unique ids, no internal ids and no grade letters', () => {
    const ids = STATION_HEALTH_PAGE_COPY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of STATION_HEALTH_PAGE_COPY) {
      expect(entry.text).not.toMatch(/\b(FR|TC|EV|NFR|TR)-\d|ADR|\[Corpus|#\d+/);
      expect(entry.text).not.toMatch(/\bgrade\b/i);
    }
    expect(STATION_HEALTH_PAGE_COPY.length).toBeGreaterThan(200);
  });
});
