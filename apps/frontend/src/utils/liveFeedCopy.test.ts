/**
 * Live feed copy: every string is in the catalog and free of internal ids.
 * [Corpus: tests] [Corpus: doc-standards]
 */

import { describe, expect, it } from 'vitest';

import * as copy from './liveFeedCopy';
import { findInternalDocRefs } from './internalDocRefGuard';

describe('liveFeedCopy', () => {
  it('lists every string export in LIVE_FEED_COPY with unique ids', () => {
    const strings = (Object.values(copy) as unknown[]).filter(
      (v): v is string => typeof v === 'string',
    );
    const texts = copy.LIVE_FEED_COPY.map((entry) => entry.text);
    expect(new Set(texts)).toEqual(new Set(strings));
    const ids = copy.LIVE_FEED_COPY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('feed.'))).toBe(true);
  });

  it('has no internal doc refs', () => {
    for (const entry of copy.LIVE_FEED_COPY) {
      expect(findInternalDocRefs(entry.text)).toEqual([]);
    }
  });
});
