import { describe, expect, it } from 'vitest';
import {
  icaoMarkerHtml,
  icaoMarkerIconSize,
  regionChipHtml,
  regionChipIconSize,
} from './liveMapIcaoMarker';

describe('liveMapIcaoMarker', () => {
  it('sizes icons for ICAO length', () => {
    expect(icaoMarkerIconSize('KJFK')[0]).toBeGreaterThanOrEqual(44);
  });

  it('highlights on hover', () => {
    expect(icaoMarkerHtml('KJFK', false)).toContain('111827');
    expect(icaoMarkerHtml('KJFK', true)).toContain('0f766e');
  });

  it('sizes region chips by label length within bounds', () => {
    expect(regionChipIconSize('Malta', 1)).toEqual([expect.any(Number), 24]);
    expect(regionChipIconSize('Malta', 1)[0]).toBeGreaterThanOrEqual(64);
    expect(regionChipIconSize('x'.repeat(200), 999)[0]).toBe(260);
    expect(regionChipIconSize('Canada', 12)[0]).toBeGreaterThan(
      regionChipIconSize('Malta', 1)[0],
    );
  });

  it('renders region chip name, count badge and hover colours', () => {
    const resting = regionChipHtml('Canada', 12, false);
    expect(resting).toContain('data-testid="live-map-region-chip"');
    expect(resting).toContain('<span>Canada</span>');
    expect(resting).toContain('>12</span>');
    expect(resting).toContain('111827');
    expect(regionChipHtml('Canada', 12, true)).toContain('0f766e');
  });
});
