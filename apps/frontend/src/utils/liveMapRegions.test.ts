import { describe, expect, it } from 'vitest';
import { placeRegion } from './liveMapRegions';

describe('live map regions', () => {
  it('names continents and sub-regions', () => {
    expect(placeRegion(40.6, -73.7)).toMatchObject({
      name: 'North America',
      continent: 'North America',
    });
    expect(placeRegion(15, -86).name).toBe('Central America');
    expect(placeRegion(18, -70).name).toBe('Caribbean');
    expect(placeRegion(-15, -60).continent).toBe('South America');
    expect(placeRegion(50, 10).name).toBe('Europe');
    expect(placeRegion(30, 45).name).toBe('Middle East');
    expect(placeRegion(22, 78).name).toBe('South Asia');
    expect(placeRegion(5, 115).name).toBe('Southeast Asia');
    expect(placeRegion(55, 90).name).toBe('North Asia');
    expect(placeRegion(5, 20).continent).toBe('Africa');
    expect(placeRegion(-25, 135).name).toBe('Oceania');
    expect(placeRegion(-20, -150)).toMatchObject({
      name: 'Pacific',
      continent: 'Oceania',
    });
  });

  it('falls back when a coordinate is outside the boxes', () => {
    expect(placeRegion(-70, 10).continent).toBe('Antarctica');
    expect(placeRegion(14, -40)).toMatchObject({
      name: 'North America',
      anchor: [14, -40],
    });
    expect(placeRegion(0, -100).name).toBe('South America');
    expect(placeRegion(80, 0).name).toBe('Europe');
    expect(placeRegion(-40, 10).name).toBe('Africa');
    expect(placeRegion(2, 170).name).toBe('Asia');
    expect(placeRegion(-10, 70).name).toBe('Oceania');
  });
});
