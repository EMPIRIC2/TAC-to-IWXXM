import { describe, expect, it } from 'vitest';

import { PAGE_TITLE } from './resultCard';

describe('result card status', () => {
  it('names the page TAC to IWXXM', () => {
    expect(PAGE_TITLE).toBe('TAC to IWXXM');
    expect(PAGE_TITLE).not.toBe('METAR-2-IWXXM');
  });
});
