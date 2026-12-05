/**
 * World map of cached TAC reports.
 */
import type { LivePlace } from '@/models/liveMap';
import { LiveWorldMapView } from './LiveWorldMapView';
import { useLiveWorldMap } from '@/hooks/useLiveWorldMap';

export { StationPopup } from './StationPopup';

/**
 * Live world map shell.
 * @example
 * const _ = true;
 */
export function LiveWorldMap({
  focusStation = '',
  onOpenPlace,
  onOpenStationHealth,
}: {
  focusStation?: string;
  /** Load the clicked report into the converter above the map. */
  onOpenPlace?: (place: LivePlace) => void;
  /** Navigate to Station health for an ICAO (F39). */
  onOpenStationHealth?: (icao: string) => void;
}) {
  const map = useLiveWorldMap({ focusStation, onOpenPlace, onOpenStationHealth });
  return <LiveWorldMapView {...map} />;
}
