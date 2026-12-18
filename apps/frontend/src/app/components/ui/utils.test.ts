/**
 * `cn` keeps the design type-size classes next to text colours.
 * [Corpus: ui-style §Shared controls] [Corpus: tests TC-UIR-003]
 */
import { describe, expect, it } from 'vitest';

import { cn } from './utils';

describe('cn', () => {
  it('keeps text-control when a variant adds a text colour', () => {
    expect(cn('text-control font-semibold', 'text-primary')).toBe(
      'text-control font-semibold text-primary',
    );
  });

  it('still lets a later size replace an earlier one', () => {
    expect(cn('text-control', 'text-nav')).toBe('text-nav');
    expect(cn('text-sm', 'text-tag')).toBe('text-tag');
  });
});
