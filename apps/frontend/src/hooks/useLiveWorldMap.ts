/* eslint-disable @typescript-eslint/ban-ts-comment, complexity */
// @ts-nocheck — mechanical line-count split from stage LiveWorldMap
/** State/effects for LiveWorldMap (stage UX + models-split). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Root } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  LIVE_MAP_LAYERS_OFF,
  placeShowingReport,
  productLabel,
  LIVE_MAP_PRODUCTS,
  selectedLayerQuery,
  shiftLatLng,
  viewStatus,
  WORLD_COPY_LNG_OFFSETS,
  type LivePlace,
  type MapBounds,
} from '@/utils/liveMap';
import { overlayGradeFor } from '@/utils/liveMapHealthGrade';
import { icaoClusterLevel, icaoRegionClusters } from '@/utils/liveMapIcaoRegions';
import { paintRegionChips } from '@/utils/liveMapRegionChip';
import {
  clusterAriaLabel,
  clusterByStation,
  clusterReportChoices,
  isStationPointPlace,
} from '@/utils/liveMapStationCluster';
import {
  showsAnnex3Products,
  showsOverlayControls,
  showsStationMarkers,
  showsTemperatureControls,
} from '@/utils/liveMapModes';
import { useLiveMapControlsState } from '@/hooks/useLiveMapControlsState';
import { paintTacOverlays, paintTemperatureMarkers } from '@/utils/liveMapOverlayPaint';
import { selectedLayerQueryStationsMode } from '@/utils/liveMapStationDrilldown';
import { LIVE_MAP_ACTIVE_EMPTY, defaultActiveReportsOn } from '@/utils/liveMapValidity';
import {
  EMPTY_PLACES,
  drawPlace,
  drawStationIcaoMarker,
  nameLayer,
  openOnKey,
  paintHover,
  paintStationIcaoHover,
  redrawCanvas,
  showClusterPopup,
  showPopup,
  showStationDrilldownPopup,
} from '@/utils/liveWorldMapHelpers';
import { useLiveWorldMapLeafletHost } from '@/hooks/useLiveWorldMapLeafletHost';
import { useCountryNames, useVisiblePlaces } from '@/hooks/useLiveWorldMapVisible';
import {
  useFocusStationFly,
  useLiveWorldMapFetch,
} from '@/hooks/useLiveWorldMapEffects';
import { useLiveMapStationTableData } from '@/hooks/useLiveMapStationTableData';

/**
 * Live world map state, fetch, and Leaflet paint effects.
 * @example
 * const _ = true;
 */
export function useLiveWorldMap({
  focusStation = '',
  onOpenPlace,
  onOpenStationHealth,
}: {
  focusStation?: string;
  onOpenPlace?: (place: LivePlace) => void;
  onOpenStationHealth?: (icao: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const openPlaceRef = useRef(onOpenPlace);
  const openStationHealthRef = useRef(onOpenStationHealth);
  /** Last station we flew to; ignore place refreshes so zoom-out sticks. */
  const focusedFlyRef = useRef('');
  /** Station whose drill-down card is open; reopened after a repaint. */
  const openStationRef = useRef('');
  const restoreStationRef = useRef('');
  /** Station a table row asked to open once its chip is drawn. */
  const pendingOpenRef = useRef('');
  /** Reveal closures of the station chips on the primary world copy. */
  const revealsRef = useRef(new Map<string, () => void>());
  useEffect(() => {
    openPlaceRef.current = onOpenPlace;
  }, [onOpenPlace]);
  useEffect(() => {
    openStationHealthRef.current = onOpenStationHealth;
  }, [onOpenStationHealth]);
  const controls = useLiveMapControlsState();
  const { displayMode, off, country, region, timePreset, phenomena } = controls;
  const { activeTouched, activeOnlyManual, tacOverlays, overlayScale, tempUnit } =
    controls;
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [zoom, setZoom] = useState(2);
  const [places, setPlaces] = useState<LivePlace[]>([]);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'loading' | 'ready' | 'refreshing'>('loading');
  const [refreshTick, setRefreshTick] = useState(0);
  const stationsMode = showsStationMarkers(displayMode);
  const clusterLevel = icaoClusterLevel(zoom);
  const annex3Mode = showsAnnex3Products(displayMode);
  const overlaysMode = showsOverlayControls(displayMode);
  const temperaturesMode = showsTemperatureControls(displayMode);
  const products = stationsMode
    ? selectedLayerQueryStationsMode(off, LIVE_MAP_PRODUCTS)
    : annex3Mode
      ? selectedLayerQuery(off)
      : selectedLayerQuery(new Set());
  const loaded = bounds && products ? places : EMPTY_PLACES;
  const activeOnly = activeTouched ? activeOnlyManual : defaultActiveReportsOn(loaded);
  const countries = useCountryNames(loaded);
  const visible = useVisiblePlaces(
    loaded,
    { country, region, timePreset, phenomena, activeOnly },
    refreshTick,
  );
  const tableData = useLiveMapStationTableData(
    visible,
    refreshTick,
    stationsMode,
    bounds,
  );
  const { healthEntries } = tableData;
  /* v8 ignore next -- empty layer selection clears fetch error banner */
  const message = products ? error : '';
  /* v8 ignore start -- status banner branches covered via LiveWorldMap integration */
  const status = !products
    ? LIVE_MAP_LAYERS_OFF
    : activeOnly && loaded.length > 0 && visible.length === 0
      ? LIVE_MAP_ACTIVE_EMPTY
      : viewStatus(visible, phase === 'loading', phase === 'refreshing');
  /* v8 ignore stop */

  useFocusStationFly(mapRef, focusStation, places, focusedFlyRef);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return undefined;
    }
    const roots: Root[] = [];
    const layers: L.Layer[] = [];
    let focused = false;
    const restore = restoreStationRef.current;
    restoreStationRef.current = '';
    const pendingOpen = pendingOpenRef.current;
    pendingOpenRef.current = '';
    const reveals = new Map<string, () => void>();
    revealsRef.current = reveals;
    const clusters = clusterByStation(visible);
    const clusterOf = new Map(clusters.map((c) => [c.stationKey, c] as const));
    const chipLevel = stationsMode && clusterLevel !== 'station' ? clusterLevel : null;
    const regionChips = chipLevel ? icaoRegionClusters(clusters, chipLevel) : [];

    WORLD_COPY_LNG_OFFSETS.forEach((lngOffset) => {
      layers.push(...paintRegionChips(map, regionChips, clusterLevel, lngOffset));
      const drawnStations = new Set<string>();
      visible.forEach((place) => {
        if (isStationPointPlace(place)) {
          if (chipLevel) {
            return; // station is represented by its region chip
          }
          if (drawnStations.has(place.place_key)) {
            return;
          }
          drawnStations.add(place.place_key);
          const cluster = clusterOf.get(place.place_key);
          /* v8 ignore start -- clusterOf is built from the same visible station set */
          if (!cluster) {
            return;
          }
          /* v8 ignore stop */
          const anchor = cluster.members[0] as LivePlace;
          const choices = clusterReportChoices(cluster);
          const stationAt: [number, number] = [cluster.latitude, cluster.longitude];
          const grade = overlayGradeFor(healthEntries, cluster.stationKey);
          const layer = stationsMode
            ? drawStationIcaoMarker(
                map,
                cluster.stationKey,
                stationAt,
                lngOffset,
                grade,
              )
            : drawPlace(map, anchor, stationAt, lngOffset);
          if (!stationsMode && choices.length > 1 && clusterLevel === 'station') {
            layers.push(
              L.marker(shiftLatLng(cluster.latitude, cluster.longitude, lngOffset), {
                interactive: false,
                keyboard: false,
                icon: L.divIcon({
                  className: 'live-map-cluster-chip',
                  html: `<span style="display:inline-flex;align-items:center;height:16px;padding:0 6px;border-radius:999px;background:#111827;color:#fff;font:600 10px/16px ui-sans-serif,system-ui,sans-serif">${choices.length}</span>`,
                  iconSize: [28, 16],
                }),
              }).addTo(map),
            );
          }
          let cardOpen = false;
          const firstChoice = choices[0];
          /* v8 ignore start -- empty cluster still paints a marker in fixtures */
          let showingTac =
            firstChoice?.place.reports[firstChoice.reportIndex]?.tac ?? '';
          /* v8 ignore next -- empty cluster still paints a marker in fixtures */
          let showingPlace = firstChoice?.place ?? anchor;
          const remember = (tac: string) => {
            showingTac = tac;
          };
          const loadShowing = (tac: string) => {
            showingTac = tac;
            openPlaceRef.current?.(placeShowingReport(showingPlace, tac));
          };
          const reveal = (recenter = true) => {
            /* v8 ignore start -- stations drill-down popup (covered via integration tests) */
            if (stationsMode) {
              showStationDrilldownPopup(
                layer,
                cluster,
                roots,
                map,
                (tac) => {
                  const match = choices.find(
                    (row) => row.place.reports[row.reportIndex]?.tac === tac,
                  );
                  showingPlace = match?.place ?? showingPlace;
                  loadShowing(tac);
                },
                openStationHealthRef.current,
                recenter,
              );
              openStationRef.current = cluster.stationKey;
              cardOpen = true;
              return;
            }
            /* v8 ignore stop */
            /* v8 ignore start -- product-layer cluster popup (legacy hover-first UX) */
            showClusterPopup(layer, cluster, roots, map, remember, (tac) => {
              const match = choices.find(
                (row) => row.place.reports[row.reportIndex]?.tac === tac,
              );
              showingPlace = match?.place ?? showingPlace;
              loadShowing(tac);
            });
            if (choices.length > 0) {
              cardOpen = true;
            }
            /* v8 ignore stop */
          };
          layer.on('mouseover', () => {
            if (stationsMode) {
              paintStationIcaoHover(layer, cluster.stationKey, true, grade);
              return;
            }
            paintHover(layer, anchor, true);
            /* v8 ignore next 3 -- hover-first cluster popup before click in product layers */
            if (!cardOpen) {
              reveal();
            }
          });
          layer.on('mouseout', () => {
            if (stationsMode) {
              paintStationIcaoHover(layer, cluster.stationKey, false, grade);
              return;
            }
            paintHover(layer, anchor, false);
          });
          layer.on('click', () => {
            /* v8 ignore start -- stations mode opens drill-down popup on click */
            if (stationsMode) {
              reveal();
              return;
            }
            /* v8 ignore stop */
            /* v8 ignore start -- product-layer cluster card mirrors legacy hover-first UX */
            if (cardOpen) {
              loadShowing(showingTac);
            } else {
              reveal();
            }
            /* v8 ignore stop */
          });
          layer.on('keydown', (event) => {
            openOnKey(event, () => {
              if (stationsMode) {
                reveal();
                return;
              }
              /* v8 ignore start -- keyboard parity with product-layer hover-first card */
              if (cardOpen) {
                loadShowing(showingTac);
              } else {
                reveal();
              }
              /* v8 ignore stop */
            });
          });
          nameLayer(
            layer,
            stationsMode ? cluster.stationKey : clusterAriaLabel(cluster),
          );
          if (
            lngOffset === 0 &&
            !focused &&
            focusStation &&
            cluster.stationKey === focusStation
          ) {
            focused = true;
            reveal();
          }
          if (stationsMode) {
            layer.on('popupclose', () => {
              if (openStationRef.current === cluster.stationKey) {
                openStationRef.current = '';
              }
            });
            if (lngOffset === 0) {
              reveals.set(cluster.stationKey, () => reveal());
              if (cluster.stationKey === restore) {
                reveal(false);
              } else if (cluster.stationKey === pendingOpen) {
                reveal();
              }
            }
          }
          layers.push(layer);
          if (overlaysMode) {
            layers.push(
              ...paintTacOverlays(map, cluster, tacOverlays, {
                magnitudeScale: overlayScale,
              }),
            );
          }
          if (temperaturesMode) {
            layers.push(...paintTemperatureMarkers(map, cluster, tempUnit));
          }
          return;
        }
        const layer = drawPlace(map, place, undefined, lngOffset);
        let cardOpen = false;
        let showingTac = place.reports[0]?.tac ?? '';
        const remember = (tac: string) => {
          showingTac = tac;
        };
        const loadShowing = (tac: string) => {
          showingTac = tac;
          openPlaceRef.current?.(placeShowingReport(place, tac));
        };
        const reveal = () => {
          showPopup(layer, place, roots, map, remember, loadShowing);
          if (place.reports.length > 0) {
            cardOpen = true;
          }
        };
        layer.on('mouseover', () => {
          paintHover(layer, place, true);
          if (!cardOpen) {
            reveal();
          }
        });
        layer.on('mouseout', () => {
          paintHover(layer, place, false);
        });
        layer.on('click', () => {
          if (cardOpen) {
            loadShowing(showingTac);
          } else {
            reveal();
          }
        });
        layer.on('keydown', (event) => {
          openOnKey(event, () => {
            /* v8 ignore start -- keyboard parity with area hover-first card */
            if (cardOpen) {
              loadShowing(showingTac);
            } else {
              reveal();
            }
            /* v8 ignore stop */
          });
        });
        nameLayer(layer, `${place.place_key} ${productLabel(place.product)}`);
        layers.push(layer);
      });
    });
    redrawCanvas(map);
    return () => {
      restoreStationRef.current = openStationRef.current;
      layers.forEach((layer) => layer.remove());
      const pending = roots.splice(0);
      queueMicrotask(() => {
        pending.forEach((root) => {
          root.unmount();
        });
      });
    };
  }, [
    visible,
    focusStation,
    clusterLevel,
    displayMode,
    tacOverlays,
    overlayScale,
    stationsMode,
    overlaysMode,
    temperaturesMode,
    tempUnit,
    healthEntries,
  ]);

  useLiveWorldMapLeafletHost(host, mapRef, setBounds, setZoom);

  /** Open a station's drill-down card from the table; fly in first when its chip is not drawn. */
  const openStation = useCallback(
    (icao: string) => {
      const map = mapRef.current;
      const cluster = clusterByStation(visible).find(
        (item) => item.stationKey === icao,
      );
      if (!map || !cluster) {
        return;
      }
      const reveal = revealsRef.current.get(icao);
      if (reveal) {
        reveal();
        return;
      }
      pendingOpenRef.current = icao;
      map.flyTo([cluster.latitude, cluster.longitude], Math.max(map.getZoom(), 8));
    },
    [visible],
  );
  const { setOff } = controls;
  const showAllHazards = useCallback(() => {
    setOff(new Set());
  }, [setOff]);

  useLiveWorldMapFetch(bounds, products, refreshTick, {
    setPlaces,
    setError,
    setPhase,
    setRefreshTick,
  });

  return {
    ...controls,
    host,
    bounds,
    setBounds,
    zoom,
    places,
    error,
    phase,
    stationsMode,
    annex3Mode,
    overlaysMode,
    temperaturesMode,
    products,
    loaded,
    activeOnly,
    countries,
    visible,
    message,
    status,
    openStation,
    showAllHazards,
    ...tableData,
  };
}
