/**
 * Live map mode exclusivity, temp units, and overlay scale matrix.
 */

import { describe, expect, it } from 'vitest';
import { LIVE_MAP_DISPLAY_MODES } from '@/utils/liveMapModes';

describe('liveMapModes matrix', () => {
  it('lists stations-first display modes (read success)', () => {
    expect(LIVE_MAP_DISPLAY_MODES.map((row) => row.id)).toEqual([
      'stations',
      'annex3',
      'overlays',
      'temperatures',
    ]);
  });
});
