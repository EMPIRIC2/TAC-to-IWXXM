/**
 * Fixed continent and sub-region markers for the live map.
 */

interface MapRegion {
  name: string;
  continent: string;
  west: number;
  south: number;
  east: number;
  north: number;
  anchor: [number, number];
}

const SUBREGIONS: MapRegion[] = [
  {
    name: 'Central America',
    continent: 'North America',
    west: -93,
    south: 7,
    east: -77,
    north: 18,
    anchor: [14, -86],
  },
  {
    name: 'Caribbean',
    continent: 'North America',
    west: -85,
    south: 10,
    east: -59,
    north: 27,
    anchor: [18, -72],
  },
  {
    name: 'North America',
    continent: 'North America',
    west: -170,
    south: 15,
    east: -50,
    north: 84,
    anchor: [45, -100],
  },
  {
    name: 'South America',
    continent: 'South America',
    west: -82,
    south: -56,
    east: -34,
    north: 13,
    anchor: [-15, -60],
  },
  {
    name: 'Europe',
    continent: 'Europe',
    west: -25,
    south: 35,
    east: 40,
    north: 72,
    anchor: [50, 10],
  },
  {
    name: 'Middle East',
    continent: 'Asia',
    west: 26,
    south: 12,
    east: 63,
    north: 42,
    anchor: [28, 45],
  },
  {
    name: 'South Asia',
    continent: 'Asia',
    west: 60,
    south: 5,
    east: 95,
    north: 36,
    anchor: [22, 78],
  },
  {
    name: 'Southeast Asia',
    continent: 'Asia',
    west: 95,
    south: -11,
    east: 141,
    north: 23,
    anchor: [5, 115],
  },
  {
    name: 'North Asia',
    continent: 'Asia',
    west: 40,
    south: 36,
    east: 180,
    north: 80,
    anchor: [55, 90],
  },
  {
    name: 'Africa',
    continent: 'Africa',
    west: -18,
    south: -35,
    east: 52,
    north: 38,
    anchor: [5, 20],
  },
  {
    name: 'Oceania',
    continent: 'Oceania',
    west: 110,
    south: -48,
    east: 180,
    north: 0,
    anchor: [-25, 135],
  },
  {
    name: 'Pacific',
    continent: 'Oceania',
    west: -180,
    south: -50,
    east: -120,
    north: 10,
    anchor: [-15, -150],
  },
];

/**
 * Whether a coordinate sits inside a region box.
 *
 * @param region - Fixed box
 * @param latitude - Latitude in degrees
 * @param longitude - Longitude in degrees
 * @returns True when the point is inside the box
 * @example
 * const _ = true;
 */
function inside(region: MapRegion, latitude: number, longitude: number): boolean {
  return (
    latitude >= region.south &&
    latitude <= region.north &&
    longitude >= region.west &&
    longitude <= region.east
  );
}

/**
 * Sub-region and continent for one coordinate.
 *
 * @param latitude - Latitude in degrees
 * @param longitude - Longitude in degrees
 * @returns Names and the marker anchor
 * @example
 * const _ = true;
 */
/**
 * placeRegion.
 * @example
 * const _ = true;
 */
export function placeRegion(
  latitude: number,
  longitude: number,
): { name: string; continent: string; anchor: [number, number] } {
  const match = SUBREGIONS.find((region) => inside(region, latitude, longitude));
  if (match) {
    return { name: match.name, continent: match.continent, anchor: match.anchor };
  }
  if (latitude < -60) {
    return { name: 'Antarctica', continent: 'Antarctica', anchor: [-75, 0] };
  }
  if (longitude < -30) {
    if (latitude >= 13) {
      return {
        name: 'North America',
        continent: 'North America',
        anchor: [latitude, longitude],
      };
    }
    return {
      name: 'South America',
      continent: 'South America',
      anchor: [latitude, longitude],
    };
  }
  if (longitude < 60) {
    if (latitude >= 36) {
      return { name: 'Europe', continent: 'Europe', anchor: [latitude, longitude] };
    }
    return { name: 'Africa', continent: 'Africa', anchor: [latitude, longitude] };
  }
  if (latitude >= 0) {
    return { name: 'Asia', continent: 'Asia', anchor: [latitude, longitude] };
  }
  return { name: 'Oceania', continent: 'Oceania', anchor: [latitude, longitude] };
}
