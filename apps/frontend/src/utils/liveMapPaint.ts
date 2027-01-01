/**
 * Live map geometry, paint, and filter helpers.
 */
import { LIVE_MAP_EDGE_SLACK, LIVE_MAP_POINT_SLACK } from './liveMapCopy';

/**
 * pointerSlack.
 * @example
 * const _ = true;
 */
export function pointerSlack(kind: 'point' | 'line' | 'polygon' | 'circle'): number {
  if (kind === 'point') {
    return LIVE_MAP_POINT_SLACK;
  }
  return LIVE_MAP_EDGE_SLACK;
}

const PRODUCT_LABELS: Record<string, string> = {
  metar: 'METAR',
  speci: 'SPECI',
  taf: 'TAF',
  airmet: 'AIRMET',
  gairmet: 'G-AIRMET',
  sigmet: 'SIGMET',
  vaa: 'Volcanic ash',
  tca: 'Tropical cyclone',
  vona: 'Volcano notice',
};

const PRODUCT_COLORS: Record<string, string> = {
  metar: '#1d4ed8',
  speci: '#0369a1',
  taf: '#0f766e',
  airmet: '#c2410c',
  gairmet: '#a16207',
  sigmet: '#b91c1c',
  vaa: '#6d28d9',
  tca: '#be185d',
  vona: '#4338ca',
};

/**
 * Plain name for a map layer.
 *
 * @param product - Layer id
 * @returns Operator label
 * @example
 * const _ = true;
 */
/**
 * productLabel.
 * @example
 * const _ = true;
 */
export function productLabel(product: string): string {
  return PRODUCT_LABELS[product] ?? product.toUpperCase();
}

/**
 * Pin color for one product.
 *
 * @param product - Layer id
 * @returns CSS color
 * @example
 * const _ = true;
 */
/**
 * pinColor.
 * @example
 * const _ = true;
 */
export function pinColor(product: string): string {
  return PRODUCT_COLORS[product] ?? '#1d4ed8';
}

/**
 * Fill and outline for a product shape. The outline stays white so it is not the fill.
 *
 * @param product - Layer id
 * @returns Leaflet path options
 * @example
 * const _ = true;
 */
/**
 * shapePaint.
 * @example
 * const _ = true;
 */
export function shapePaint(product: string): {
  color: string;
  weight: number;
  fillColor: string;
  fillOpacity: number;
} {
  return {
    color: '#ffffff',
    weight: 2,
    fillColor: pinColor(product),
    fillOpacity: 0.45,
  };
}

/**
 * Opacity for one stored copy. The newest is solid. Earlier copies fade.
 *
 * @param index - 0 is the newest report
 * @returns Fill opacity
 * @example
 * const _ = true;
 */
/**
 * copyOpacity.
 * @example
 * const _ = true;
 */
export function copyOpacity(index: number): number {
  if (index <= 0) {
    return 1;
  }
  if (index === 1) {
    return 0.45;
  }
  return 0.25;
}

/**
 * Longitude offsets for Leaflet world copies when tiles wrap (±360°).
 *
 * Vector layers project once; tiles repeat. Paint the same overlay at these
 * offsets so SIGMET polygons and station markers appear on looped globe copies.
 */
/**
 * WORLD_COPY_LNG_OFFSETS.
 */
export const WORLD_COPY_LNG_OFFSETS = [-360, 0, 360] as const;

/**
 * Shift a point by a world-copy longitude offset.
 *
 * @param latitude - Degrees north
 * @param longitude - Degrees east on the primary copy
 * @param lngOffset - Degrees to add (−360, 0, or 360)
 * @returns Latitude and shifted longitude
 * @example
 * const _ = true;
 */
/**
 * shiftLatLng.
 * @example
 * const _ = true;
 */
export function shiftLatLng(
  latitude: number,
  longitude: number,
  lngOffset: number,
): [number, number] {
  return [latitude, longitude + lngOffset];
}

/**
 * Shift every vertex of a line or polygon by a world-copy longitude offset.
 *
 * @param positions - Latitude/longitude pairs on the primary copy
 * @param lngOffset - Degrees to add (−360, 0, or 360)
 * @returns Positions on that world copy
 * @example
 * const _ = true;
 */
/**
 * shiftPositions.
 * @example
 * const _ = true;
 */
export function shiftPositions(
  positions: [number, number][],
  lngOffset: number,
): [number, number][] {
  return positions.map(([latitude, longitude]) => [latitude, longitude + lngOffset]);
}

/**
 * Keep places that pass the country, region, time, and phenomenon choices.
 *
 * @param places - Places already loaded for the view
 * @param filters - Current choices. Country and region use `all` for no narrowing
 * @returns Places still drawn
 * @example
 * const _ = true;
 */
