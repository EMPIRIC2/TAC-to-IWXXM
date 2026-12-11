/**
 * Health-overlay colours on ICAO chips (F37 / F39).
 */

import { describe, expect, it, vi } from 'vitest';
import type L from 'leaflet';

vi.mock('leaflet', () => ({
  default: {
    marker: vi.fn(() => ({
      addTo: vi.fn(function addTo(this: unknown) {
        return this;
      }),
    })),
    divIcon: vi.fn((options: unknown) => options),
    Polyline: { prototype: { _containsPoint: vi.fn(() => false) } },
  },
}));

import LeafletMock from 'leaflet';
import { drawStationIcaoMarker, paintStationIcaoHover } from './liveMapIcaoChip';
import { icaoMarkerHtml } from './liveMapIcaoMarker';

describe('ICAO chip grade colours', () => {
  it('draws a grade-coloured chip and restores the grade colour after hover', () => {
    drawStationIcaoMarker({} as unknown as L.Map, 'TTPP', [10.6, -61.3], 0, 'A');
    expect(vi.mocked(LeafletMock.divIcon).mock.calls.at(-1)?.[0]).toMatchObject({
      html: expect.stringContaining('data-grade="A"'),
    });
    const host = document.createElement('div');
    host.innerHTML = icaoMarkerHtml('TTPP', false, 0, 'F');
    const live = { setIcon: vi.fn(), getElement: () => host };
    paintStationIcaoHover(live as unknown as L.Layer, 'TTPP', true);
    const pill = host.querySelector<HTMLElement>('[data-testid="live-map-icao-chip"]');
    expect(pill?.style.background).toBe('rgb(15, 118, 110)');
    paintStationIcaoHover(live as unknown as L.Layer, 'TTPP', false);
    expect(pill?.style.background).toBe('rgb(220, 38, 38)');
  });

  it('swaps the icon with the grade when the chip is not on the map yet', () => {
    const marker = { setIcon: vi.fn(), getElement: () => null };
    paintStationIcaoHover(marker as unknown as L.Layer, 'TTPP', false, 'B');
    expect(marker.setIcon).toHaveBeenCalledWith(
      expect.objectContaining({ html: expect.stringContaining('data-grade="B"') }),
    );
    const bare = { setIcon: vi.fn() };
    paintStationIcaoHover(bare as unknown as L.Layer, 'TTPP', false);
    expect(bare.setIcon).toHaveBeenCalledWith(
      expect.objectContaining({ html: expect.not.stringContaining('data-grade') }),
    );
  });
});
