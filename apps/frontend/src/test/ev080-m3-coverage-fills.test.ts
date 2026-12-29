/**
 * EV-080 M3 — remaining branch/statement fills for file-name helpers.
 */
import { describe, expect, it } from 'vitest';

import { sanitizeOutputFilename } from '@/utils/outputFilename';

describe('EV-080 outputFilename edges', () => {
  it('sanitizeOutputFilename keeps last path segment', () => {
    expect(sanitizeOutputFilename('dir\\sub/name.xml')).toBe('name');
    expect(sanitizeOutputFilename('')).toBe('manual_input');
  });
});
