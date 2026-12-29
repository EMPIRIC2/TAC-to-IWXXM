/**
 * OSM tile URL + Leaflet corner attribution (UX-2026-10-30-map-data-attribution).
 */
import { describe, expect, it } from 'vitest';
import { findInternalDocRefs } from '@/utils/internalDocRefGuard';
import { OSM_TILE_ATTRIBUTION, OSM_TILE_URL } from '@/utils/mapTileAttribution';

describe('mapTileAttribution', () => {
  it('names OpenStreetMap contributors and the ODbL with a copyright link', () => {
    expect(OSM_TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(OSM_TILE_ATTRIBUTION).toMatch(/OpenStreetMap/i);
    expect(OSM_TILE_ATTRIBUTION).toMatch(/contributors/i);
    expect(OSM_TILE_ATTRIBUTION).toMatch(/Open Database License|\bODbL\b/i);
    expect(OSM_TILE_ATTRIBUTION).toContain('https://www.openstreetmap.org/copyright');
    expect(findInternalDocRefs(OSM_TILE_ATTRIBUTION)).toEqual([]);
    // Pre-fix bare credit must not satisfy the shared constant.
    expect(OSM_TILE_ATTRIBUTION).not.toBe('© OpenStreetMap');
  });
});
