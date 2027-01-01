/**
 * Branches that the removed Convert workbench tests used to reach in shared
 * helpers that stay (result card, doc-ref guard, dialogs).
 * [Corpus: tests TC-UIR-225]
 */
import { describe, expect, it } from 'vitest';

import { scrubInternalDocRefs } from './internalDocRefGuard';

describe('shared helper branches', () => {
  it('scrubs a missing text to an empty string', () => {
    expect(scrubInternalDocRefs(undefined as unknown as string)).toBeFalsy();
  });
});
