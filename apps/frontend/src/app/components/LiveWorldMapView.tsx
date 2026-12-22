/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Presentational layout for the live world map: control bar, notice,
 * canvas, stations table, and active warnings strip.
 * [Corpus: product §F37] [Corpus: ui-style]
 */

import {
  DECODE_VISUALS_BETA,
  DECODE_VISUALS_FEEDBACK,
  DECODE_VISUALS_FEEDBACK_URL,
} from '@/utils/decodeVisualsCopy';
import {
  LIVE_MAP_CANVAS,
  LIVE_MAP_NOTICE,
  LIVE_MAP_SPACE,
  LIVE_MAP_ZOOM_HINT,
  spaceWeatherListColor,
} from '@/utils/liveMap';
import {
  LIVE_MAP_OVERLAY_SCALE,
  clampOverlayMagnitudeScale,
} from '@/utils/liveMapModes';
import { toggleTacOverlay } from '@/utils/liveMapTacLayers';
import { icaoClusterLevel } from '@/utils/liveMapIcaoRegions';
import { LiveMapActiveWarnings } from './LiveMapActiveWarnings';
import { LiveMapStationTable } from './LiveMapStationTable';
import { LiveMapTacOverlayToggles } from './LiveMapTacOverlayToggles';
import { LiveWorldMapControls } from './LiveWorldMapControls';

/**
 * Presentational controls and canvas for the live world map.
 * @example
 * const _ = true;
 */
export function LiveWorldMapView(props: any) {
  const {
    host,
    tacOverlays,
    setTacOverlays,
    overlayScale,
    setOverlayScale,
    stationsMode,
    overlaysMode,
    visible,
    stationRows = [],
    warningCards = [],
    healthOverlay = false,
    setHealthOverlay,
    healthLoading = false,
    healthError = false,
    openStation,
    showAllHazards,
    zoom = 2,
  } = props;
  return (
    <div className="flex flex-col gap-3" data-testid="live-world-map">
      <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-950">
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          <span data-testid="live-map-beta">{DECODE_VISUALS_BETA}</span>
          {'. '}
          <a className="underline" href={DECODE_VISUALS_FEEDBACK_URL}>
            {DECODE_VISUALS_FEEDBACK}
          </a>
        </p>
        <LiveWorldMapControls {...props} />
        {overlaysMode ? (
          <div className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-800">
            <LiveMapTacOverlayToggles
              visibility={tacOverlays}
              places={visible}
              onToggle={(id) => {
                setTacOverlays((current: unknown) =>
                  toggleTacOverlay(current as never, id),
                );
              }}
            />
            <label
              className="mt-2 flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-gray-400 uppercase"
              data-testid="live-map-overlay-scale"
            >
              {LIVE_MAP_OVERLAY_SCALE}
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={overlayScale}
                data-testid="live-map-overlay-scale-slider"
                onChange={(event) => {
                  setOverlayScale(
                    clampOverlayMagnitudeScale(Number(event.target.value)),
                  );
                }}
              />
            </label>
          </div>
        ) : null}
      </div>
      <p
        id="live-map-notice"
        className="px-1 text-xs text-gray-400 dark:text-gray-500"
        data-testid="live-map-notice"
      >
        {LIVE_MAP_NOTICE} {LIVE_MAP_ZOOM_HINT}{' '}
        <span data-testid="live-map-space" style={{ color: spaceWeatherListColor(0) }}>
          {LIVE_MAP_SPACE}
        </span>
      </p>
      <div
        ref={host}
        role="region"
        aria-label={LIVE_MAP_CANVAS}
        aria-describedby="live-map-notice"
        className="z-0 h-[min(70dvh,44rem)] min-h-[24rem] w-full overflow-hidden rounded-2xl border border-gray-200 shadow-sm dark:border-gray-800"
        data-testid="live-map-canvas"
      />
      {stationsMode ? (
        <LiveMapStationTable
          rows={stationRows}
          overlayOn={healthOverlay}
          onOverlay={(next) => setHealthOverlay?.(next)}
          overlayLoading={healthLoading}
          overlayError={healthError}
          onRowClick={openStation}
          clustered={icaoClusterLevel(zoom) !== 'station'}
        />
      ) : null}
      <LiveMapActiveWarnings
        cards={warningCards}
        onShowAll={() => showAllHazards?.()}
      />
    </div>
  );
}
