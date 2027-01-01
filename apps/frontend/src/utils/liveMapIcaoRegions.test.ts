/**
 * ICAO region / sub-region clustering for Stations map mode (F37).
 */
import { describe, expect, it } from 'vitest';
import { icaoRegionName } from './liveMapIcaoRegions';

describe('liveMapIcaoRegions', () => {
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
});
