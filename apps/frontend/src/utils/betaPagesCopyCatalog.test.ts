/**
 * Beta page copy catalog: every entry has a unique id and some text.
 * [Corpus: tests]
 */
import { describe, expect, it } from 'vitest';

import { BETA_PAGES_COPY_CATALOG } from './betaPagesCopyCatalog';
import { collectOperatorVisibleCopy } from './operatorVisibleCopy';

describe('BETA_PAGES_COPY_CATALOG', () => {
  it('has unique ids and text for every entry', () => {
    const ids = BETA_PAGES_COPY_CATALOG.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of BETA_PAGES_COPY_CATALOG) {
      expect(entry.text.trim().length).toBeGreaterThan(0);
    }
  });

  it('is part of the operator copy catalog', () => {
    const all = new Set(collectOperatorVisibleCopy().map((entry) => entry.id));
    for (const entry of BETA_PAGES_COPY_CATALOG) {
      expect(all.has(entry.id)).toBe(true);
    }
  });
});
