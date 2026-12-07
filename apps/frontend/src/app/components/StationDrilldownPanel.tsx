/**
 * Station-centric live map drill-in panel. [Corpus: product §F37/F9/F39] [Corpus: ui-style]
 */
/* eslint-disable complexity, react-hooks/set-state-in-effect */

import { useEffect, useState } from 'react';
import { airports } from '@/utils/airportsData';
import {
  formatObservedAt,
  LIVE_MAP_SEND_TO_CONVERTER,
  LIVE_MAP_TAC,
} from '@/utils/liveMap';
import {
  compareMetarTrendToTafOutlook,
  latestReportForProduct,
  LIVE_MAP_DRILL_DECODE,
  LIVE_MAP_DRILL_EMPTY,
  LIVE_MAP_DRILL_HEALTH,
  LIVE_MAP_DRILL_METAR,
  LIVE_MAP_DRILL_OPEN_HEALTH,
  LIVE_MAP_DRILL_SPECI,
  LIVE_MAP_DRILL_TAF,
  LIVE_MAP_DRILL_TREND,
  speciIntroducedSinceMetar,
  stationHealthFlagVisible,
} from '@/utils/liveMapStationDrilldown';
import type { StationCluster } from '@/utils/liveMapStationCluster';
import { fetchStationHealthDetail } from '@/utils/stationHealthApi';
import { useLiveMapStationDecode } from '@/hooks/useLiveMapStationDecode';
import { DecodePanel } from './DecodePanel';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';

/**
 * Station drill-down: latest METAR/TAF/SPECI, decode, trend compare, health.
 *
 * @param props.cluster - Same-station cluster
 * @param props.onLoad - Send TAC to Convert
 * @param props.onOpenStationHealth - Navigate to Station health
 * @example
 * const _ = true;
 */
export function StationDrilldownPanel({
  cluster,
  layout = 'side',
  onLoad,
  onOpenStationHealth,
}: {
  cluster: StationCluster;
  layout?: 'side' | 'stack';
  onLoad?: (tac: string) => void;
  onOpenStationHealth?: (icao: string) => void;
}) {
  const icao = cluster.stationKey;
  const airportName = airports.findWhere({ icao })?.name;
  const metar = latestReportForProduct(cluster, 'metar');
  const taf = latestReportForProduct(cluster, 'taf');
  const speciRows = speciIntroducedSinceMetar(cluster);
  const trend = compareMetarTrendToTafOutlook(metar?.report.tac, taf?.report.tac);

  const [decodeProduct, setDecodeProduct] = useState<string | null>(null);
  const decodeTacText =
    decodeProduct === 'taf'
      ? taf?.report.tac
      : decodeProduct === 'speci'
        ? speciRows[0]?.tac
        : metar?.report.tac;
  const decode = useLiveMapStationDecode(
    decodeTacText,
    decodeProduct ?? undefined,
    Boolean(decodeProduct),
  );

  const [healthGrade, setHealthGrade] = useState<string | undefined>();
  const [healthTier1, setHealthTier1] = useState<Array<{ band: string }>>([]);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setHealthError(false);
    fetchStationHealthDetail(icao, controller.signal)
      .then((body) => {
        const window = body.windows?.['6h'] ?? Object.values(body.windows ?? {})[0];
        setHealthGrade(window?.overall_grade);
        setHealthTier1(window?.tier1_dimensions ?? []);
      })
      .catch(() => {
        setHealthGrade(undefined);
        setHealthTier1([]);
        setHealthError(true);
      });
    return () => controller.abort();
  }, [icao]);

  const showHealthFlag = stationHealthFlagVisible(healthGrade, healthTier1);

  return (
    <div
      data-testid="live-map-station-drilldown"
      data-layout={layout}
      className="flex max-h-[min(28rem,70vh)] flex-col gap-3 overflow-y-auto text-sm text-gray-900"
    >
      <header className="flex flex-wrap items-baseline gap-2 border-b border-gray-100 pb-2 dark:border-gray-800">
        <h3
          className="text-base font-bold tracking-wide"
          data-testid="live-map-station-icao"
        >
          {icao}
        </h3>
        {airportName ? (
          <span className="text-xs text-gray-600" data-testid="live-map-station-name">
            {airportName}
          </span>
        ) : null}
      </header>

      {showHealthFlag ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs dark:border-amber-900 dark:bg-amber-950/40">
          <span data-testid="live-map-station-health-flag">
            {LIVE_MAP_DRILL_HEALTH}: grade {healthGrade ?? '—'}
          </span>
          {onOpenStationHealth ? (
            <button
              type="button"
              className="ml-2 font-medium text-amber-900 underline dark:text-amber-200"
              data-testid="live-map-station-health-link"
              onClick={(event) => {
                event.stopPropagation();
                onOpenStationHealth(icao);
              }}
            >
              {LIVE_MAP_DRILL_OPEN_HEALTH}
            </button>
          ) : null}
        </div>
      ) : healthError ? null : (
        <p className="text-xs text-gray-500" data-testid="live-map-station-health-ok">
          Station health: no Tier-1 concerns in the latest window.
        </p>
      )}

      <ReportSection
        title={LIVE_MAP_DRILL_METAR}
        testId="live-map-drill-metar"
        tac={metar?.report.tac}
        observedAt={metar?.report.observed_at}
        decodeOpen={decodeProduct === 'metar'}
        onDecode={() => setDecodeProduct('metar')}
        onLoad={onLoad}
      />
      <ReportSection
        title={LIVE_MAP_DRILL_TAF}
        testId="live-map-drill-taf"
        tac={taf?.report.tac}
        observedAt={taf?.report.observed_at}
        decodeOpen={decodeProduct === 'taf'}
        onDecode={() => setDecodeProduct('taf')}
        onLoad={onLoad}
      />
      <section data-testid="live-map-drill-speci">
        <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
          {LIVE_MAP_DRILL_SPECI}
        </h4>
        {speciRows.length === 0 ? (
          <p className="mt-1 text-xs text-gray-600">{LIVE_MAP_DRILL_EMPTY}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {speciRows.map((row) => (
              <li
                key={row.observed_at}
                className="rounded-md bg-gray-50 p-2 dark:bg-gray-900"
              >
                <p className="text-xs text-gray-600">
                  {formatObservedAt(row.observed_at)}
                </p>
                <pre className="mt-1 whitespace-pre-wrap font-mono text-xs">
                  {row.tac}
                </pre>
                <div className="mt-1 flex gap-2">
                  <button
                    type="button"
                    className="text-xs font-medium underline"
                    data-testid="live-map-drill-speci-decode"
                    onClick={(event) => {
                      event.stopPropagation();
                      setDecodeProduct('speci');
                    }}
                  >
                    {LIVE_MAP_DRILL_DECODE}
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium underline"
                    data-testid="live-map-drill-speci-send"
                    onClick={(event) => {
                      event.stopPropagation();
                      onLoad?.(row.tac);
                    }}
                  >
                    {LIVE_MAP_SEND_TO_CONVERTER}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section data-testid="live-map-drill-trend">
        <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
          {LIVE_MAP_DRILL_TREND}
        </h4>
        {!trend.metarTrend && !trend.tafOutlook ? (
          <p className="mt-1 text-xs text-gray-600">{LIVE_MAP_DRILL_EMPTY}</p>
        ) : (
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <div
              className={`rounded-md p-2 text-xs ${trend.differs ? 'border border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30' : 'bg-gray-50 dark:bg-gray-900'}`}
              data-testid="live-map-drill-trend-metar"
            >
              <span className="font-semibold">METAR TREND</span>
              <p className="mt-1 whitespace-pre-wrap">{trend.metarTrend ?? '—'}</p>
            </div>
            <div
              className={`rounded-md p-2 text-xs ${trend.differs ? 'border border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/30' : 'bg-gray-50 dark:bg-gray-900'}`}
              data-testid="live-map-drill-trend-taf"
            >
              <span className="font-semibold">TAF outlook</span>
              <p className="mt-1 whitespace-pre-wrap">{trend.tafOutlook ?? '—'}</p>
            </div>
          </div>
        )}
        {trend.differs ? (
          <p
            className="mt-1 text-xs text-gray-600"
            data-testid="live-map-drill-trend-differs"
          >
            TREND and TAF outlook differ — review both sources.
          </p>
        ) : null}
      </section>

      {decodeProduct ? (
        <section data-testid="live-map-drill-decode">
          <DecodePanel
            segments={(decode.result?.segments ?? []).map((seg) => ({
              start: seg.start,
              end: seg.end,
              code: seg.code,
              explanation: seg.explanation,
            }))}
            residuals={(decode.result?.residuals ?? []).map((res) => ({
              start: res.start,
              end: res.end,
              text: res.text,
            }))}
            summary={decode.result?.summary ?? ''}
            product={decodeProduct.toUpperCase()}
            loading={decode.loading}
            error={decode.error}
            defaultOpen
            density="compact"
          />
        </section>
      ) : null}
    </div>
  );
}

/** One METAR/TAF section with optional decode and send actions. */
function ReportSection({
  title,
  testId,
  tac,
  observedAt,
  decodeOpen,
  onDecode,
  onLoad,
}: {
  title: string;
  testId: string;
  tac?: string;
  observedAt?: string;
  decodeOpen: boolean;
  onDecode: () => void;
  onLoad?: (tac: string) => void;
}) {
  return (
    <section data-testid={testId}>
      <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
        {title}
      </h4>
      {!tac ? (
        <p className="mt-1 text-xs text-gray-600">{LIVE_MAP_DRILL_EMPTY}</p>
      ) : (
        <>
          {observedAt ? (
            <p className="mt-1 text-xs text-gray-600">{formatObservedAt(observedAt)}</p>
          ) : null}
          <Collapsible className="mt-1">
            <CollapsibleTrigger className="cursor-pointer text-xs font-medium">
              {LIVE_MAP_TAC}
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-md bg-gray-50 p-2 font-mono text-xs dark:bg-gray-900">
                {tac}
              </pre>
            </CollapsibleContent>
          </Collapsible>
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              className={`text-xs font-medium underline ${decodeOpen ? 'text-gray-900' : ''}`}
              data-testid={`${testId}-decode`}
              onClick={(event) => {
                event.stopPropagation();
                onDecode();
              }}
            >
              {LIVE_MAP_DRILL_DECODE}
            </button>
            <button
              type="button"
              className="text-xs font-medium underline"
              data-testid={`${testId}-send`}
              onClick={(event) => {
                event.stopPropagation();
                onLoad?.(tac);
              }}
            >
              {LIVE_MAP_SEND_TO_CONVERTER}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
