import { describe, expect, it } from 'vitest';
import {
  icaoChipPalette,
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

  it('colours the resting chip by health grade when the overlay is on', () => {
    expect(icaoMarkerHtml('KJFK', false, 0, 'A')).toContain('15803d');
    expect(icaoMarkerHtml('KJFK', false, 0, 'A')).toContain('data-grade="A"');
    expect(icaoMarkerHtml('KJFK', false, 0, 'n/a')).toContain('6b7280');
    expect(icaoMarkerHtml('KJFK', true, 0, 'F')).toContain('0f766e');
    expect(icaoMarkerHtml('KJFK', false)).not.toContain('data-grade');
    expect(icaoChipPalette(false, null).bg).toBe('#111827');
    expect(icaoChipPalette(false, 'F').bg).toBe('#dc2626');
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
