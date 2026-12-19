/**
 * Class merging keeps the design font-size names next to colour classes.
 * [Corpus: ui-style §Buttons] [Corpus: tests]
 */
import { describe, expect, it } from 'vitest';

import { buttonVariants } from './button';
import { cn } from './utils';

describe('cn', () => {
  it('keeps text-control when a text colour follows (buttons stay 12px)', () => {
    expect(cn('text-control', 'text-primary')).toBe('text-control text-primary');
    expect(buttonVariants({ variant: 'outline' })).toContain('text-control');
    expect(buttonVariants({ variant: 'default' })).toContain('text-control');
  });

  it('still lets a later size win over an earlier one', () => {
    expect(cn('text-control', 'text-nav')).toBe('text-nav');
    expect(cn('text-sm', 'text-tag')).toBe('text-tag');
  });
});
