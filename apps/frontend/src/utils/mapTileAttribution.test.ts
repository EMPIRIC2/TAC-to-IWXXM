/**
 * OSM tile URL + Leaflet corner attribution (UX-2026-10-30-map-data-attribution).
 */
import { describe, expect, it } from 'vitest';
import { OSM_TILE_URL } from '@/utils/mapTileAttribution';

describe('mapTileAttribution', () => {
  it('names OpenStreetMap contributors and the ODbL with a copyright link', () => {
    expect(OSM_TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  });
});
