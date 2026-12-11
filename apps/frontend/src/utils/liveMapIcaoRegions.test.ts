/**
 * ICAO region / sub-region clustering for Stations map mode (F37).
 */
import { describe, expect, it } from 'vitest';
import type { StationCluster } from './liveMapStationCluster';
import {
  ICAO_STATION_ZOOM,
  ICAO_SUBREGION_ZOOM,
  icaoClusterLevel,
  icaoRegionClusters,
  icaoRegionName,
  icaoSubregionName,
  nextLevelZoom,
  regionChipAriaLabel,
  usaSubregionName,
} from './liveMapIcaoRegions';

/**
 * One same-station cluster at a coordinate.
 *
 * @param stationKey - ICAO id
 * @param latitude - Latitude in degrees
 * @param longitude - Longitude in degrees
 * @returns Station cluster with one empty place
 * @example
 * const _ = true;
 */
function station(
  stationKey: string,
  latitude: number,
  longitude: number,
): StationCluster {
  return {
    stationKey,
    latitude,
    longitude,
    members: [
      { place_key: stationKey, product: 'metar', latitude, longitude, reports: [] },
    ],
  };
}

describe('liveMapIcaoRegions', () => {
  it('switches level at zoom 4 and 6 and knows the next level zoom', () => {
    expect(ICAO_SUBREGION_ZOOM).toBe(4);
    expect(ICAO_STATION_ZOOM).toBe(6);
    expect(icaoClusterLevel(0)).toBe('region');
    expect(icaoClusterLevel(3.9)).toBe('region');
    expect(icaoClusterLevel(4)).toBe('subregion');
    expect(icaoClusterLevel(5.9)).toBe('subregion');
    expect(icaoClusterLevel(6)).toBe('station');
    expect(icaoClusterLevel(12)).toBe('station');
    expect(nextLevelZoom('region')).toBe(4);
    expect(nextLevelZoom('subregion')).toBe(6);
    expect(nextLevelZoom('station')).toBe(6);
  });

  it('maps every first letter to an ICAO / WMO region', () => {
    const expected: Record<string, string> = {
      A: 'Asia-Pacific (APAC)',
      B: 'Europe (EUR/NAT)',
      C: 'North America (NAM)',
      D: 'Africa (AFI)',
      E: 'Europe (EUR/NAT)',
      F: 'Africa (AFI)',
      G: 'Africa (AFI)',
      H: 'Africa (AFI)',
      K: 'North America (NAM)',
      L: 'Europe (EUR/NAT)',
      M: 'Caribbean / Central America (CAR)',
      N: 'Asia-Pacific (APAC)',
      O: 'Middle East (MID)',
      P: 'Asia-Pacific (APAC)',
      R: 'Asia-Pacific (APAC)',
      S: 'South America (SAM)',
      T: 'Caribbean / Central America (CAR)',
      U: 'Europe (EUR/NAT)',
      V: 'Asia-Pacific (APAC)',
      W: 'Asia-Pacific (APAC)',
      Y: 'Asia-Pacific (APAC)',
      Z: 'Asia-Pacific (APAC)',
    };
    for (const [letter, region] of Object.entries(expected)) {
      expect(icaoRegionName(`${letter}XYZ`)).toBe(region);
    }
    expect(icaoRegionName('kjfk')).toBe('North America (NAM)');
    // Alaska is ICAO NAM even though the rest of P is Pacific.
    expect(icaoRegionName('PANC')).toBe('North America (NAM)');
    expect(icaoRegionName('PHNL')).toBe('Asia-Pacific (APAC)');
    expect(icaoRegionName('XXXX')).toBe('Other');
    expect(icaoRegionName('')).toBe('Other');
  });

  it('names sub-regions from the two-letter prefix', () => {
    expect(icaoSubregionName('CYYZ', 43.7, -79.6)).toBe('Canada');
    expect(icaoSubregionName('MMMX', 19.4, -99.1)).toBe('Mexico');
    expect(icaoSubregionName('MPTO', 9.1, -79.4)).toBe('Panama');
    expect(icaoSubregionName('MZBZ', 17.5, -88.3)).toBe('Belize');
    expect(icaoSubregionName('TJSJ', 18.4, -66)).toBe('Puerto Rico');
    expect(icaoSubregionName('TTPP', 10.6, -61.3)).toBe('Trinidad and Tobago');
    expect(icaoSubregionName('SBGR', -23.4, -46.5)).toBe('Brazil');
    expect(icaoSubregionName('SWXX', -15, -47)).toBe('Brazil');
    expect(icaoSubregionName('EGLL', 51.5, -0.45)).toBe('United Kingdom');
    expect(icaoSubregionName('LFPG', 49, 2.5)).toBe('France');
    expect(icaoSubregionName('OMDB', 25.3, 55.4)).toBe('United Arab Emirates');
    expect(icaoSubregionName('FAOR', -26.1, 28.2)).toBe('South Africa');
    expect(icaoSubregionName('RJTT', 35.5, 139.8)).toBe('Japan');
    expect(icaoSubregionName('YSSY', -33.9, 151.2)).toBe('Australia');
    expect(icaoSubregionName('ZBAA', 40, 116.6)).toBe('China');
    expect(icaoSubregionName('ZKPY', 39, 125.7)).toBe('North Korea');
    expect(icaoSubregionName('PANC', 61.2, -150)).toBe('Alaska (USA)');
    expect(icaoSubregionName('uuee', 56, 37.4)).toBe('Russia');
    expect(icaoSubregionName('XQXX', 0, 0)).toBe('ICAO XQ');
  });

  it('splits contiguous-USA (K) stations by coordinate', () => {
    expect(usaSubregionName(37.6, -122.4)).toBe('USA West');
    expect(usaSubregionName(39.9, -104.7)).toBe('USA West');
    expect(usaSubregionName(41.9, -87.9)).toBe('USA Northeast');
    expect(usaSubregionName(32.9, -97)).toBe('USA Central');
    expect(usaSubregionName(40.6, -73.7)).toBe('USA Northeast');
    expect(usaSubregionName(33.6, -84.4)).toBe('USA Southeast');
    expect(icaoSubregionName('KJFK', 40.6, -73.7)).toBe('USA Northeast');
    expect(icaoSubregionName('KLAX', 33.9, -118.4)).toBe('USA West');
  });

  it('clusters stations by region with counts, centroid anchor and bounds', () => {
    const stations = [
      station('KJFK', 40, -74),
      station('KLAX', 34, -118),
      station('CYYZ', 44, -80),
      station('MMMX', 19, -99),
      station('TJSJ', 18, -66),
      station('EGLL', 52, 0),
    ];
    const regions = icaoRegionClusters(stations, 'region');
    expect(regions.map((cluster) => [cluster.name, cluster.count])).toEqual([
      ['North America (NAM)', 3],
      ['Caribbean / Central America (CAR)', 2],
      ['Europe (EUR/NAT)', 1],
    ]);
    const nam = regions[0]!;
    expect(nam.key).toBe('North America (NAM)');
    expect(nam.anchor[0]).toBeCloseTo((40 + 34 + 44) / 3);
    expect(nam.anchor[1]).toBeCloseTo((-74 - 118 - 80) / 3);
    expect(nam.bounds).toEqual([
      [34, -118],
      [44, -74],
    ]);
    expect(nam.members.map((member) => member.stationKey)).toEqual([
      'KJFK',
      'KLAX',
      'CYYZ',
    ]);
    const single = regions[2]!;
    expect(single.anchor).toEqual([52, 0]);
    expect(single.bounds).toEqual([
      [52, 0],
      [52, 0],
    ]);
  });

  it('clusters stations by sub-region and keeps the USA split', () => {
    const stations = [
      station('KJFK', 40, -74),
      station('KBOS', 42, -71),
      station('KLAX', 34, -118),
      station('CYYZ', 44, -80),
      station('CYVR', 49, -123),
      station('SBGR', -23, -46),
      station('SSXX', -25, -49),
    ];
    const subregions = icaoRegionClusters(stations, 'subregion');
    expect(subregions.map((cluster) => [cluster.name, cluster.count])).toEqual([
      ['Brazil', 2],
      ['Canada', 2],
      ['USA Northeast', 2],
      ['USA West', 1],
    ]);
    expect(icaoRegionClusters([], 'region')).toEqual([]);
  });

  it('builds the chip aria label', () => {
    expect(regionChipAriaLabel({ name: 'Canada', count: 12 })).toBe(
      'Canada, 12 stations',
    );
    expect(regionChipAriaLabel({ name: 'Malta', count: 1 })).toBe('Malta, 1 station');
  });
});
