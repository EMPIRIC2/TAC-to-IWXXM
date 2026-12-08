/** Control-bar state for the Live map (mode, layers, filters, units). */
import { useState } from 'react';
import type { MapTimePreset } from '@/utils/liveMap';
import {
  DEFAULT_OVERLAY_MAGNITUDE_SCALE,
  type LiveMapDisplayMode,
  type LiveMapTempUnit,
} from '@/utils/liveMapModes';
import {
  defaultTacOverlayVisibility,
  type TacOverlayVisibility,
} from '@/utils/liveMapTacLayers';

/**
 * Hold the Live map control-bar state in one place.
 *
 * @returns State values and setters for the control bar
 * @example
 * const _ = true;
 */
export function useLiveMapControlsState() {
  const [displayMode, setDisplayMode] = useState<LiveMapDisplayMode>('stations');
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [country, setCountry] = useState('all');
  const [region, setRegion] = useState('all');
  const [timePreset, setTimePreset] = useState<MapTimePreset>('latest');
  const [phenomena, setPhenomena] = useState<ReadonlySet<string>>(new Set());
  const [tacOverlays, setTacOverlays] = useState<TacOverlayVisibility>(
    defaultTacOverlayVisibility,
  );
  const [activeTouched, setActiveTouched] = useState(false);
  const [activeOnlyManual, setActiveOnlyManual] = useState(false);
  const [overlayScale, setOverlayScale] = useState(DEFAULT_OVERLAY_MAGNITUDE_SCALE);
  const [tempUnit, setTempUnit] = useState<LiveMapTempUnit>('C');
  return {
    displayMode,
    setDisplayMode,
    off,
    setOff,
    country,
    setCountry,
    region,
    setRegion,
    timePreset,
    setTimePreset,
    phenomena,
    setPhenomena,
    tacOverlays,
    setTacOverlays,
    activeTouched,
    setActiveTouched,
    activeOnlyManual,
    setActiveOnlyManual,
    overlayScale,
    setOverlayScale,
    tempUnit,
    setTempUnit,
  };
}
