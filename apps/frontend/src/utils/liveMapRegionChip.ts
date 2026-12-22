/**
 * Region / sub-region cluster chips for Stations map mode. [Corpus: product §F37]
 *
 * Drawn below station zoom instead of hundreds of ICAO chips; see
 * `liveMapIcaoRegions.ts` for the grouping scheme.
 */
import L from 'leaflet';
import { shiftLatLng } from '@/utils/liveMap';
import {
  regionChipHtml,
  regionChipIconSize,
  regionChipPalette,
} from '@/utils/liveMapIcaoMarker';
import {
  nextLevelZoom,
  regionChipAriaLabel,
  type IcaoClusterLevel,
  type IcaoRegionCluster,
} from '@/utils/liveMapIcaoRegions';
import { nameLayer, openOnKey } from '@/utils/liveWorldMapHelpers';

/**
 * Draw one region / sub-region cluster chip (Stations map mode, low zoom).
 *
 * @param map - Leaflet map
 * @param cluster - Region chip with its member stations
 * @param lngOffset - World-copy longitude shift
 * @returns The marker that was added
 * @example
 * const _ = true;
 */
export function drawRegionChipMarker(
  map: L.Map,
  cluster: IcaoRegionCluster,
  lngOffset = 0,
): L.Marker {
  const size = regionChipIconSize(cluster.name, cluster.count);
  const marker = L.marker(
    shiftLatLng(cluster.anchor[0], cluster.anchor[1], lngOffset),
    {
      icon: L.divIcon({
        className: 'live-map-region-chip',
        html: regionChipHtml(cluster.name, cluster.count, false, lngOffset),
        iconSize: size,
        iconAnchor: [size[0] / 2, size[1] / 2],
      }),
    },
  );
  return marker.addTo(map);
}

/**
 * Update region chip hover styling in place.
 *
 * The pill is restyled on the element that is already under the pointer.
 * Replacing the icon (``setIcon``) would swap the DOM node mid-gesture; the
 * new node then fires ``mouseover`` again and the browser never pairs the
 * mousedown and mouseup on one element, so the click is lost.
 *
 * @param layer - Marker layer
 * @param cluster - Region chip
 * @param on - Hover state
 * @example
 * const _ = true;
 */
export function paintRegionChipHover(
  layer: L.Layer,
  cluster: IcaoRegionCluster,
  on: boolean,
) {
  const marker = layer as L.Marker;
  const pill = marker
    .getElement?.()
    ?.querySelector<HTMLElement>('[data-testid="live-map-region-chip"]');
  if (!pill) {
    const size = regionChipIconSize(cluster.name, cluster.count);
    marker.setIcon(
      L.divIcon({
        className: 'live-map-region-chip',
        html: regionChipHtml(cluster.name, cluster.count, on),
        iconSize: size,
        iconAnchor: [size[0] / 2, size[1] / 2],
      }),
    );
    return;
  }
  const { bg, border, badge } = regionChipPalette(on);
  pill.style.background = bg;
  pill.style.borderColor = border;
  // The count badge is always the last span in regionChipHtml.
  (pill.lastElementChild as HTMLElement).style.background = badge;
}

const REGION_FLY_PADDING: [number, number] = [48, 48];

/**
 * Fly into a region chip so the next cluster level appears.
 *
 * Fits the member stations with padding. A region whose members span the
 * globe would fit at the same zoom it was drawn at, so when the fitted zoom
 * still sits below the next level the map flies to the cluster centre at
 * that level instead.
 *
 * @param map - Leaflet map
 * @param cluster - Region chip that was activated
 * @param level - Level the chip was drawn at
 * @param lngOffset - World-copy longitude shift
 * @example
 * const _ = true;
 */
export function flyToRegionCluster(
  map: L.Map,
  cluster: IcaoRegionCluster,
  level: IcaoClusterLevel,
  lngOffset = 0,
): void {
  const [[south, west], [north, east]] = cluster.bounds;
  const bounds = L.latLngBounds([
    shiftLatLng(south, west, lngOffset),
    shiftLatLng(north, east, lngOffset),
  ]);
  const floor = nextLevelZoom(level);
  const fitted = (
    map as L.Map & {
      getBoundsZoom?: (b: L.LatLngBounds, inside?: boolean, pad?: L.Point) => number;
    }
  ).getBoundsZoom?.(bounds, false, REGION_FLY_PADDING as unknown as L.Point);
  if (typeof fitted === 'number' && fitted < floor) {
    map.flyTo(shiftLatLng(cluster.anchor[0], cluster.anchor[1], lngOffset), floor);
    return;
  }
  map.flyToBounds(bounds, { padding: REGION_FLY_PADDING, maxZoom: floor + 2 });
}

/**
 * Paint every region chip for one world copy and wire hover, click and keys.
 *
 * @param map - Leaflet map
 * @param chips - Region or sub-region clusters
 * @param level - Level the chips belong to
 * @param lngOffset - World-copy longitude shift
 * @returns Layers that were added (caller removes them on repaint)
 * @example
 * const _ = true;
 */
export function paintRegionChips(
  map: L.Map,
  chips: readonly IcaoRegionCluster[],
  level: IcaoClusterLevel,
  lngOffset = 0,
): L.Layer[] {
  return chips.map((chip) => {
    const layer = drawRegionChipMarker(map, chip, lngOffset);
    const dive = () => {
      flyToRegionCluster(map, chip, level, lngOffset);
    };
    layer.on('mouseover', () => {
      paintRegionChipHover(layer, chip, true);
    });
    layer.on('mouseout', () => {
      paintRegionChipHover(layer, chip, false);
    });
    layer.on('click', dive);
    layer.on('keydown', (event) => {
      openOnKey(event, dive);
    });
    nameLayer(layer, regionChipAriaLabel(chip));
    return layer;
  });
}
