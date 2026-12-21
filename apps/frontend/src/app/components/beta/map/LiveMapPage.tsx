/**
 * Beta Live map page (`/live-map`, view `visuals`): head with Filters,
 * Beta notice, filter panel, verdict, the Leaflet map with status-shaped
 * station markers, then "Selected station" and "Stations in view".
 * Data: `GET /api/v1/live-map` (existing fetch and refresh) and
 * `GET /api/v1/station-health` Tier 1 scores.
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: api §Live map]
 * [Corpus: product §F37] [Corpus: tests]
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useFocusStationFly } from '@/hooks/useLiveWorldMapEffects';
import type { AppView } from '@/utils/appRoutes';
import {
  BETA_LOAD_FAILED,
  BETA_LOADING_LABEL,
  BETA_RETRY_LABEL,
} from '@/utils/betaPagesCopy';
import type { LivePlace, MapBounds } from '@/utils/liveMap';
import {
  LMP_FILTERS,
  LMP_METRICS_FAILED,
  LMP_METRICS_FAILED_SUB,
  LMP_METRICS_LOADING,
  LMP_NOTICE_NOT_YET,
  LMP_NOTICE_SUMMARY,
  LMP_NOTICE_WORKS,
  LMP_REGION_CHIPS,
  LMP_SHOW,
  LMP_TITLE,
} from '@/utils/liveMapPageCopy';
import {
  filtersForStation,
  LMP_DEFAULT_FILTERS,
  normalizeStation,
  regionOption,
  type LmpFilters,
} from '@/utils/liveMapPageFilters';
import { buildVerdict, pickStation, type LmpMetric } from '@/utils/liveMapPageMetrics';
import { pageSub } from '@/utils/liveMapPageRows';
import { replaceStationParam } from '@/utils/liveMapPageUrl';
import { Button } from '../../ui/button';
import { FilterIcon } from '../BetaIcons';
import {
  BetaNotice,
  BetaPageFrame,
  BetaPageHead,
  BetaVerdict,
} from '../BetaPrimitives';
import { LiveMapCanvas } from './LiveMapCanvas';
import { LiveMapFilterPanel } from './LiveMapFilterPanel';
import { LiveMapSelected } from './LiveMapSelected';
import { LiveMapStations } from './LiveMapStations';
import { useLiveMapPageData, type LmpData } from './useLiveMapPageData';
import { useLiveMapPageLeaflet, type LmpView } from './useLiveMapPageLeaflet';

/**
 * Props for {@link LiveMapPage}.
 * @example
 * const _ = true;
 */
export interface LiveMapPageProps {
  /** Open another page, with an optional query string. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Station to select and centre on when the page opens. */
  focusStation?: string;
  /** Shell contract: send a report to Convert. The design draws no control for it. */
  onOpenPlace?: (place: LivePlace) => void;
}

/**
 * Props for {@link VerdictPanel}.
 * @example
 * const _ = true;
 */
interface VerdictPanelProps {
  /** Page data. */
  data: LmpData;
  /** Metric id. */
  metric: LmpMetric;
  /** Select a station and open its section. */
  onShow: (code: string) => void;
}

/**
 * Loading or error verdict of the station health scores, when the metric
 * needs them; null when the scores are there (or not needed). The age
 * metric comes from the reports, so it never waits for the scores.
 *
 * @param data - Page data
 * @param metric - Metric id
 * @returns Verdict panel or null
 */
function metricsVerdict(data: LmpData, metric: LmpMetric) {
  if (metric === 'age' || data.metrics === 'ready' || data.metrics === 'idle') {
    return null;
  }
  if (data.metrics === 'loading') {
    return (
      <BetaVerdict
        tone="neutral"
        headingId="map-verdict-head"
        head={LMP_METRICS_LOADING}
        live
        testId="map-metrics-loading"
      />
    );
  }
  return (
    <BetaVerdict
      tone="neutral"
      headingId="map-verdict-head"
      head={LMP_METRICS_FAILED}
      sub={LMP_METRICS_FAILED_SUB}
      live
      testId="map-metrics-error"
      action={
        <Button
          type="button"
          variant="outline"
          data-testid="map-metrics-retry"
          onClick={data.retryMetrics}
        >
          {BETA_RETRY_LABEL}
        </Button>
      }
    />
  );
}

/**
 * Verdict, loading or error panel.
 *
 * @param props - See {@link VerdictPanelProps}
 */
function VerdictPanel({ data, metric, onShow }: VerdictPanelProps) {
  if (data.error) {
    return (
      <BetaVerdict
        tone="bad"
        headingId="map-verdict-head"
        head={BETA_LOAD_FAILED}
        live
        testId="map-error"
        action={
          <Button type="button" data-testid="map-retry" onClick={data.retry}>
            {BETA_RETRY_LABEL}
          </Button>
        }
      />
    );
  }
  if (data.loading) {
    return (
      <BetaVerdict
        tone="neutral"
        headingId="map-verdict-head"
        head={BETA_LOADING_LABEL}
        live
        testId="map-loading"
      />
    );
  }
  const metrics = metricsVerdict(data, metric);
  if (metrics) {
    return metrics;
  }
  const verdict = buildVerdict(data.stations, metric, data.warnings);
  const first = verdict.first;
  return (
    <BetaVerdict
      tone={verdict.tone}
      headingId="map-verdict-head"
      head={verdict.head}
      sub={verdict.sub}
      live
      testId="map-verdict"
      action={
        first ? (
          <Button
            type="button"
            data-testid="map-verdict-show"
            onClick={() => onShow(first.code)}
          >
            {LMP_SHOW} {first.code}
          </Button>
        ) : undefined
      }
    />
  );
}

/**
 * Live map page.
 *
 * @param props.onNavigate - Open another page
 * @param props.focusStation - Station to select when the page opens
 * @example
 * const _ = true;
 */
export function LiveMapPage({ onNavigate, focusStation = '' }: LiveMapPageProps) {
  const focus = normalizeStation(focusStation);
  const [filters, setFilters] = useState<LmpFilters>(() =>
    focus ? filtersForStation(focus) : LMP_DEFAULT_FILTERS,
  );
  const [filtOpen, setFiltOpen] = useState(false);
  const [metric, setMetric] = useState<LmpMetric>('tt');
  const [selected, setSelected] = useState(focus);
  const [open, setOpen] = useState<'stn' | 'tbl' | null>(focus ? 'stn' : null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const region = regionOption(filters.icao);
  const view = useMemo<LmpView>(
    () => ({ center: region.center, zoom: region.zoom }),
    [region],
  );
  const mapRef = useLiveMapPageLeaflet(host, view, setBounds);
  const data = useLiveMapPageData(filters, bounds);
  const focusedRef = useRef('');
  useFocusStationFly(mapRef, focus, data.places, focusedRef);
  const pick = useCallback((code: string) => {
    setSelected(code);
    setOpen('stn');
    replaceStationParam(code);
  }, []);
  // A pick from the table closes the table, so focus moves to the station.
  const focusSelectedRef = useRef(false);
  const pickFromTable = useCallback(
    (code: string) => {
      focusSelectedRef.current = true;
      pick(code);
    },
    [pick],
  );
  useEffect(() => {
    if (focusSelectedRef.current) {
      focusSelectedRef.current = false;
      document
        .querySelector<HTMLElement>('[data-testid="map-selected-toggle"]')
        ?.focus();
    }
  });
  const toggle = (id: 'stn' | 'tbl') =>
    setOpen((current) => (current === id ? null : id));
  const current = pickStation(data.stations, selected);
  return (
    <BetaPageFrame pageId="map">
      <BetaPageHead
        pageId="map"
        title={LMP_TITLE}
        sub={pageSub(data.dataTime)}
        actions={
          <Button
            type="button"
            variant="outline"
            aria-expanded={filtOpen}
            aria-controls={filtOpen ? 'map-filters' : undefined}
            data-testid="map-filters-toggle"
            onClick={() => setFiltOpen((value) => !value)}
          >
            <FilterIcon />
            {LMP_FILTERS}
          </Button>
        }
      />
      <BetaNotice
        pageId="map"
        summary={LMP_NOTICE_SUMMARY}
        worksNow={LMP_NOTICE_WORKS}
        notYet={LMP_NOTICE_NOT_YET}
        onNavigate={onNavigate}
      />
      {filtOpen ? <LiveMapFilterPanel filters={filters} onChange={setFilters} /> : null}
      <VerdictPanel data={data} metric={metric} onShow={pick} />
      <LiveMapCanvas
        host={host}
        mapRef={mapRef}
        stations={data.stations}
        stationPlaces={data.stationPlaces}
        areas={data.areas}
        layers={filters.layers}
        metric={metric}
        onMetric={setMetric}
        selected={current ? current.code : ''}
        onPick={pick}
        chip={LMP_REGION_CHIPS[filters.icao] as string}
        view={bounds}
      />
      <div className="bp-stack">
        {current ? (
          <LiveMapSelected
            station={current}
            metric={metric}
            open={open === 'stn'}
            onToggle={() => toggle('stn')}
            onNavigate={onNavigate}
          />
        ) : null}
        <LiveMapStations
          stations={data.stations}
          metric={metric}
          open={open === 'tbl'}
          onToggle={() => toggle('tbl')}
          selected={current ? current.code : ''}
          onPick={pickFromTable}
        />
      </div>
    </BetaPageFrame>
  );
}
