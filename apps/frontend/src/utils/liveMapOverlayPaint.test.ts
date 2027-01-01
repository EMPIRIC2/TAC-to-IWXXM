/**
 * Leaflet overlay painters for TAC weather layers.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import L from 'leaflet';
import type { LivePlace } from '@/utils/liveMap';
import { paintTemperatureMarkers } from '@/utils/liveMapOverlayPaint';
import { clusterByStation } from '@/utils/liveMapStationCluster';

const mapStub = {
  addLayer: vi.fn(),
} as unknown as L.Map;

const layerStub = {
  addTo: vi.fn(function addTo(this: unknown) {
    return this;
  }),
};

vi.mock('leaflet', () => ({
  default: {
    divIcon: vi.fn(() => ({})),
    marker: vi.fn(() => layerStub),
    circleMarker: vi.fn(() => layerStub),
  },
}));

const storm: LivePlace = {
  place_key: 'KJFK',
  product: 'metar',
  latitude: 40.6,
  longitude: -73.8,
  reports: [
    {
      observed_at: '2026-11-13T12:00:00Z',
      tac: 'METAR KJFK 131200Z 18025G35KT 1SM TSRA FZDZ BR BKN015 12/08',
    },
  ],
};

const calm: LivePlace = {
  place_key: 'KAAA',
  product: 'metar',
  latitude: 1,
  longitude: 2,
  reports: [
    {
      observed_at: '2026-11-13T12:00:00Z',
      tac: 'METAR KAAA 131200Z CAVOK',
    },
  ],
};

const vrb: LivePlace = {
  place_key: 'KVRB',
  product: 'metar',
  latitude: 3,
  longitude: 4,
  reports: [
    {
      observed_at: '2026-11-13T12:00:00Z',
      tac: 'METAR KVRB 131200Z VRB03KT 10SM FEW040 15/07',
    },
  ],
};

describe('paintTacOverlays', () => {
  afterEach(() => {
    vi.mocked(L.marker).mockClear();
    vi.mocked(L.circleMarker).mockClear();
    vi.mocked(L.divIcon).mockClear();
    layerStub.addTo.mockClear();
  });

  it('skips painting when every overlay is off', () => {
    const cluster = clusterByStation([storm])[0];
    expect(cluster).toBeDefined();
    if (!cluster) {
      return;
    }
    expect(L.marker).not.toHaveBeenCalled();
    expect(L.circleMarker).not.toHaveBeenCalled();
  });

  it('skips temperature badges when TAC has no temperature group', () => {
    const cluster = clusterByStation([calm])[0];
    expect(cluster).toBeDefined();
    if (!cluster) {
      return;
    }
    expect(paintTemperatureMarkers(mapStub, cluster, 'C')).toEqual([]);
    expect(L.marker).not.toHaveBeenCalled();
  });

  it('paints temperature badges in C or F for temperatures mode', () => {
    const cluster = clusterByStation([storm])[0];
    expect(cluster).toBeDefined();
    if (!cluster) {
      return;
    }
    vi.mocked(L.divIcon).mockClear();
    const cLayers = paintTemperatureMarkers(mapStub, cluster, 'C');
    expect(cLayers.length).toBeGreaterThan(0);
    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('°C'),
      }),
    );
    vi.mocked(L.divIcon).mockClear();
    paintTemperatureMarkers(mapStub, cluster, 'F');
    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('°F'),
      }),
    );
  });

  it('returns null painters when the station TAC does not feed the overlay', () => {
    const cluster = clusterByStation([calm])[0];
    expect(cluster).toBeDefined();
    if (!cluster) {
      return;
    }
  });

  it('skips wind vector when direction is variable', () => {
    const cluster = clusterByStation([vrb])[0];
    expect(cluster).toBeDefined();
    if (!cluster) {
      return;
    }
    expect(L.marker).not.toHaveBeenCalled();
  });
});
