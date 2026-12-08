/** placesInBounds keeps only what the map shows; rowCapNote explains the cap. */
import { describe, expect, it } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import {
  LIVE_MAP_TABLE_ROW_CAP,
  placesInBounds,
  pointInBounds,
  rowCapNote,
  wrapLng,
} from './liveMapInView';

const place = (key: string, latitude: number, longitude: number): LivePlace => ({
  place_key: key,
  product: 'metar',
  latitude,
  longitude,
  geometry: { kind: 'point' },
  reports: [],
});

describe('liveMapInView', () => {
  it('wraps longitudes into -180..180', () => {
    expect(wrapLng(190)).toBe(-170);
    expect(wrapLng(-190)).toBe(170);
    expect(wrapLng(0)).toBe(0);
  });

  it('tests latitude, a plain box, an antimeridian box, and a whole-world box', () => {
    const box = { west: -70, south: 5, east: -50, north: 20 };
    expect(pointInBounds(10, -61, box)).toBe(true);
    expect(pointInBounds(30, -61, box)).toBe(false);
    expect(pointInBounds(10, -80, box)).toBe(false);
    const dateline = { west: 170, south: -10, east: -170, north: 10 };
    expect(pointInBounds(0, 175, dateline)).toBe(true);
    expect(pointInBounds(0, -175, dateline)).toBe(true);
    expect(pointInBounds(0, 0, dateline)).toBe(false);
    expect(pointInBounds(0, 0, { west: -540, south: -90, east: 540, north: 90 })).toBe(
      true,
    );
  });

  it('keeps every place without bounds and filters with them', () => {
    const places = [place('TTPP', 10.6, -61.3), place('EGLL', 51.5, -0.5)];
    expect(placesInBounds(places, null)).toHaveLength(2);
    const inView = placesInBounds(places, {
      west: -70,
      south: 5,
      east: -50,
      north: 20,
    });
    expect(inView.map((p) => p.place_key)).toEqual(['TTPP']);
  });

  it('notes the cap only when rows were cut', () => {
    expect(rowCapNote(10, 10)).toBe('');
    expect(rowCapNote(LIVE_MAP_TABLE_ROW_CAP, 4927)).toContain('first 200 of 4927');
  });
});
