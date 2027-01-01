/**
 * ICAO location-indicator lookup tables for Stations map clustering.
 *
 * Kept apart from the clustering logic in `liveMapIcaoRegions.ts` (file
 * budget). See that module's JSDoc for the region scheme. [Corpus: product §F37]
 */

/** ICAO / WMO regional office names used for level-1 chips. */
export const NAM = 'North America (NAM)';
export const CAR = 'Caribbean / Central America (CAR)';
export const SAM = 'South America (SAM)';
export const EUR = 'Europe (EUR/NAT)';
export const AFI = 'Africa (AFI)';
export const MID = 'Middle East (MID)';
export const APAC = 'Asia-Pacific (APAC)';
export const OTHER = 'Other';

/** First letter of the location indicator → region. */
export const REGION_BY_LETTER: Readonly<Record<string, string>> = {
  A: APAC,
  B: EUR,
  C: NAM,
  D: AFI,
  E: EUR,
  F: AFI,
  G: AFI,
  H: AFI,
  K: NAM,
  L: EUR,
  M: CAR,
  N: APAC,
  O: MID,
  P: APAC,
  R: APAC,
  S: SAM,
  T: CAR,
  U: EUR,
  V: APAC,
  W: APAC,
  Y: APAC,
  Z: APAC,
};

/** Two-letter prefixes whose region differs from their letter (Alaska). */
export const REGION_BY_PREFIX: Readonly<Record<string, string>> = {
  PA: NAM,
  PF: NAM,
  PO: NAM,
  PP: NAM,
};
