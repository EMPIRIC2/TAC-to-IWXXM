/**
 * "Selected station" section of the Live map page: metric tag and line;
 * open, the raw TAC, the health scores as tone tags, and the links to
 * Station health and Live feed.
 * [Corpus: ui-style §Live map] [Corpus: fr FR-090..FR-097] [Corpus: product §F37]
 */

import type { AppView } from '@/utils/appRoutes';
import {
  LMP_METRIC_AVAIL,
  LMP_NO_SCHEDULE,
  LMP_SELECTED,
  LMP_STATION_HEALTH,
  LMP_VIEW_REPORTS,
} from '@/utils/liveMapPageCopy';
import {
  healthRows,
  pctStatus,
  pctText,
  selectedSummary,
  type LmpMetric,
  type LmpStation,
  type LmpStatus,
} from '@/utils/liveMapPageMetrics';
import { rawTac } from '@/utils/liveMapPageRows';
import { feedSearch } from '@/utils/liveMapPageUrl';
import { Button } from '../../ui/button';
import { BetaAccordion, BetaMark, BetaTag, type BetaTone } from '../BetaPrimitives';

/** Tag tone of each status. */
const TONE: Record<LmpStatus, BetaTone> = { ok: 'ok', bad: 'bad', none: 'neutral' };

/**
 * Props for {@link LiveMapSelected}.
 * @example
 * const _ = true;
 */
export interface LiveMapSelectedProps {
  /** Station shown. */
  station: LmpStation;
  /** Metric the map is coloured by. */
  metric: LmpMetric;
  /** Whether the section is open. */
  open: boolean;
  /** Toggle the section. */
  onToggle: () => void;
  /** Open another page. */
  onNavigate: (view: AppView, search?: string) => void;
}

/**
 * One score as a tone tag; blank when there is none.
 *
 * @param props.value - Percent or null
 */
function ScoreTag({ value }: { value: number | null }) {
  const status = pctStatus(value);
  if (status === 'none') {
    return <span className="bp-tag" />;
  }
  return (
    <BetaTag tone={TONE[status]}>
      <BetaMark mark={status === 'bad' ? '▼' : undefined}>{pctText(value)}</BetaMark>
    </BetaTag>
  );
}

/**
 * Selected station section.
 *
 * @param props - See {@link LiveMapSelectedProps}
 * @example
 * const _ = true;
 */
export function LiveMapSelected({
  station,
  metric,
  open,
  onToggle,
  onNavigate,
}: LiveMapSelectedProps) {
  const summary = selectedSummary(station, metric);
  const health = station.health;
  const search = `?station=${encodeURIComponent(station.code)}`;
  return (
    <BetaAccordion
      id="map-selected"
      testId="map-selected"
      kicker={LMP_SELECTED}
      edge={open ? 'info' : 'neutral'}
      open={open}
      onToggle={onToggle}
      tag={
        <BetaTag tone={TONE[summary.status]} testId="map-selected-tag">
          {summary.tag}
        </BetaTag>
      }
      line={
        <>
          <span className="bp-mono">{summary.head}</span>. {summary.tail}
        </>
      }
    >
      <div className="lmp-mbody">
        <p className="bp-code" data-testid="map-selected-raw">
          {rawTac(station.row)}
        </p>
        <dl className="lmp-dl">
          {healthRows(health).map(([label, score]) => (
            <div key={label} style={{ display: 'contents' }}>
              <dt>{label}</dt>
              <dd>
                <ScoreTag value={score} />
              </dd>
            </div>
          ))}
          <dt>{LMP_METRIC_AVAIL}</dt>
          <dd data-testid="map-selected-avail">
            {health?.hasSchedule ? (
              <ScoreTag value={health.avail} />
            ) : (
              <BetaTag tone="neutral">{LMP_NO_SCHEDULE}</BetaTag>
            )}
          </dd>
        </dl>
        <div className="bp-actions">
          <Button
            type="button"
            data-testid="map-selected-health"
            onClick={() => onNavigate('stations', search)}
          >
            {LMP_STATION_HEALTH}
          </Button>
          <Button
            type="button"
            variant="outline"
            data-testid="map-selected-reports"
            onClick={() => onNavigate('feed', feedSearch(station.code, metric))}
          >
            {LMP_VIEW_REPORTS}
          </Button>
        </div>
      </div>
    </BetaAccordion>
  );
}
