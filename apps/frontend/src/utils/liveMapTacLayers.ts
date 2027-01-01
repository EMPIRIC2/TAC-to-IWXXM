/**
 * Toggleable TAC overlay layer state for the live map. [Corpus: product] F37
 */

export const LIVE_MAP_TAC_OVERLAYS = 'TAC overlays';
export const LIVE_MAP_TAC_OVERLAY_EMPTY =
  'No matching weather in the loaded reports for this overlay.';
export const LIVE_MAP_CLUSTER_PICK = 'Report at this station';
export const LIVE_MAP_CLUSTER_COUNT = 'reports at this station';

/** Overlay-mode layers (temperature is its own Live map mode). */
export const TAC_OVERLAY_LAYERS = [
  { id: 'precip', label: 'Precipitation' },
  { id: 'windVector', label: 'Wind vectors' },
  { id: 'windIntensity', label: 'Wind intensity' },
  { id: 'thunder', label: 'Thunderstorms' },
  { id: 'ice', label: 'Ice' },
] as const;
