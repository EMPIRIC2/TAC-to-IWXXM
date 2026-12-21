/**
 * Map panel of the Live map page: the Leaflet map in the design's
 * 800 / 440 box, station markers shaped by status, area layers, region
 * chip, zoom buttons and the legend row with Colour by.
 * [Corpus: ui-style §Live map] [Corpus: product §F37] [Corpus: tech-spec TR-U03]
 */

import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type L from 'leaflet';

import type { LivePlace, MapBounds } from '@/utils/liveMap';
import {
  LMP_ATTRIBUTION,
  LMP_COLOUR_BY,
  LMP_MAP_LABEL,
  LMP_ZOOM_IN,
  LMP_ZOOM_OUT,
} from '@/utils/liveMapPageCopy';
import type { LmpLayer } from '@/utils/liveMapPageFilters';
import {
  focusedMarkerCode,
  focusMarker,
  OSM_COPYRIGHT_URL,
  paintPageLayers,
} from '@/utils/liveMapPagePaint';
import {
  LMP_METRICS,
  legendTexts,
  type LmpMetric,
  type LmpStation,
} from '@/utils/liveMapPageMetrics';
import './live-map-page.css';

/**
 * Props for {@link LiveMapCanvas}.
 * @example
 * const _ = true;
 */
export interface LiveMapCanvasProps {
  /** Host element Leaflet mounts on. */
  host: RefObject<HTMLDivElement>;
  /** The map, once mounted. */
  mapRef: MutableRefObject<L.Map | null>;
  /** Stations to mark. */
  stations: readonly LmpStation[];
  /** Station places, for the temperature layer. */
  stationPlaces: readonly LivePlace[];
  /** Area places to draw. */
  areas: readonly LivePlace[];
  /** Layers that are on. */
  layers: ReadonlySet<LmpLayer>;
  /** Metric the markers are coloured by. */
  metric: LmpMetric;
  /** Change the metric. */
  onMetric: (metric: LmpMetric) => void;
  /** Selected station code. */
  selected: string;
  /** Select a station. */
  onPick: (code: string) => void;
  /** Region chip text. */
  chip: string;
  /** View bounds; markers are drawn again after each move or zoom. */
  view: MapBounds | null;
}

/**
 * Map panel.
 *
 * @param props - See {@link LiveMapCanvasProps}
 * @example
 * const _ = true;
 */
export function LiveMapCanvas(props: LiveMapCanvasProps) {
  const { host, mapRef, stations, stationPlaces, areas, layers, metric, selected } =
    props;
  const view = props.view;
  const pickRef = useRef(props.onPick);
  // Code of the marker that had focus before the markers were drawn again.
  const focusRef = useRef('');
  useEffect(() => {
    pickRef.current = props.onPick;
  }, [props.onPick]);
  const legend = legendTexts(metric);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return undefined;
    }
    const drawn = paintPageLayers(map, {
      stations,
      stationPlaces,
      areas,
      layers,
      metric,
      selected,
      onPick: (code) => pickRef.current(code),
    });
    if (focusRef.current) {
      focusMarker(focusRef.current);
      focusRef.current = '';
    }
    return () => {
      focusRef.current = focusedMarkerCode();
      drawn.forEach((layer) => layer.remove());
    };
  }, [mapRef, stations, stationPlaces, areas, layers, metric, selected, view]);

  return (
    <section aria-label={LMP_MAP_LABEL} className="bp-panel" data-testid="map-canvas">
      <div className="lmp-box">
        <div ref={host} className="lmp-host" data-testid="map-host" />
        <span className="lmp-chip" data-testid="map-region-chip">
          {props.chip}
        </span>
        <div className="lmp-zoom">
          <button
            type="button"
            aria-label={LMP_ZOOM_IN}
            data-testid="map-zoom-in"
            onClick={() => mapRef.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            aria-label={LMP_ZOOM_OUT}
            data-testid="map-zoom-out"
            onClick={() => mapRef.current?.zoomOut()}
          >
            −
          </button>
        </div>
      </div>
      <div className="lmp-legend" data-testid="map-legend">
        <label className="lmp-legend__by">
          {LMP_COLOUR_BY}
          <select
            className="bp-in"
            value={metric}
            data-testid="map-colour-by"
            onChange={(event) => props.onMetric(event.target.value as LmpMetric)}
          >
            {LMP_METRICS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {(['ok', 'bad', 'none'] as const).map((status) => (
          <span
            key={status}
            className="lmp-legend__item"
            data-testid={`map-legend-${status}`}
          >
            <span aria-hidden="true" className={`lmp-shape lmp-shape--${status}`} />
            {legend[status]}
          </span>
        ))}
        <span className="bp-grow" />
        <span className="lmp-legend__attr">
          ©{' '}
          <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer">
            {LMP_ATTRIBUTION}
          </a>
        </span>
      </div>
    </section>
  );
}
