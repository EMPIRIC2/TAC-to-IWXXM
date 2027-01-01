/**
 * Live map display modes: Annex 3 products, TAC overlays, or temperatures.
 * Modes are mutually exclusive; time-frame is shared. [Corpus: product §F37]
 */

/**
 * Operator temperature unit for the Temperatures mode.
 * @example
 * const _ = true;
 */
export type LiveMapTempUnit = 'C' | 'F';

export const LIVE_MAP_MODE_STATIONS = 'Stations';
export const LIVE_MAP_MODE_ANNEX3 = 'Product layers';
export const LIVE_MAP_MODE_OVERLAYS = 'Overlays';
export const LIVE_MAP_MODE_TEMPERATURES = 'Temperatures';
export const LIVE_MAP_MODE_GROUP = 'Map mode';
export const LIVE_MAP_OVERLAY_SCALE = 'Vector size';
export const LIVE_MAP_TEMP_UNIT = 'Temperature unit';
export const LIVE_MAP_TEMP_C = '°C';
export const LIVE_MAP_TEMP_F = '°F';
export const LIVE_MAP_SHOW_LATEST = 'Show latest';

export const LIVE_MAP_DISPLAY_MODES = [
  { id: 'stations' as const, label: LIVE_MAP_MODE_STATIONS },
  { id: 'annex3' as const, label: LIVE_MAP_MODE_ANNEX3 },
  { id: 'overlays' as const, label: LIVE_MAP_MODE_OVERLAYS },
  { id: 'temperatures' as const, label: LIVE_MAP_MODE_TEMPERATURES },
] as const;
