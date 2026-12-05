import { describe, expect, it } from 'vitest';
import { icaoMarkerHtml, icaoMarkerIconSize } from './liveMapIcaoMarker';

describe('liveMapIcaoMarker', () => {
  it('sizes icons for ICAO length', () => {
    expect(icaoMarkerIconSize('KJFK')[0]).toBeGreaterThanOrEqual(44);
  });

  it('highlights on hover', () => {
    expect(icaoMarkerHtml('KJFK', false)).toContain('111827');
    expect(icaoMarkerHtml('KJFK', true)).toContain('0f766e');
  });
});
