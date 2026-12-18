/**
 * Station health "Needs action" section: metrics below the target and the
 * setup tasks (schedules, Schematron), with the incident log link.
 * [Corpus: ui-style §Accordions] [Corpus: fr FR-090..FR-097]
 */

import { useState, type ReactNode } from 'react';

import { Button } from '@/app/components/ui/button';
import type { HealthMetricId, HealthOverview } from '@/utils/stationHealthOverviewApi';
import {
  formatPct,
  needsActionCount,
  needsActionLine,
} from '@/utils/stationHealthPageCells';
import {
  fill,
  SH,
  SH_METRIC_NAMES,
  SH_METRIC_TIPS,
} from '@/utils/stationHealthPageCopy';
import { BetaAccordion, BetaTag } from '../BetaPrimitives';
import { WRAP_STYLE } from './healthDom';

/**
 * Props for {@link HealthNeedsAction}.
 * @example
 * const _ = true;
 */
export interface HealthNeedsActionProps {
  /** Work items from the overview. */
  needs: HealthOverview['needs_action'];
  /** Target percent. */
  target: number;
  /** Number of stations, for the Schematron row. */
  stationCount: number;
  /** Whether the section is open. */
  open: boolean;
  /** Open or close the section. */
  onToggle: () => void;
  /** Open the Live feed for a station and product. */
  onViewFeed: (icao: string, product: 'TAF' | 'METAR') => void;
  /** Open the incident drawer for a station and metric. */
  onOpenIncident: (icao: string, metric: HealthMetricId) => void;
  /** Open the schedule drawer. */
  onSetSchedules: () => void;
  /** Open the incident log. */
  onIncidentLog: () => void;
}

/**
 * Row text block: bold line and small line.
 *
 * @param props.main - Bold line
 * @param props.sub - Small line
 * @example
 * const _ = true;
 */
function RowText({ main, sub }: { main: ReactNode; sub: string }) {
  return (
    <div style={{ ...WRAP_STYLE, flex: '1 1 calc(320 * var(--px))' }}>
      <div style={{ fontWeight: 600 }}>{main}</div>
      <div className="bp-small">{sub}</div>
    </div>
  );
}

const ROW_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'calc(10 * var(--px)) calc(16 * var(--px))',
  padding: 'calc(12 * var(--px)) calc(16 * var(--px))',
} as const;

const TAG_STYLE = { minWidth: 'calc(96 * var(--px))' };

/** Below-target rows shown before "Show N more". */
const BELOW_SHOWN = 3;

/**
 * Below-target items, lowest percent first (stable for equal percents).
 *
 * @param items - Below-target items
 * @returns Sorted copy
 * @example
 * const _ = true;
 */
function worstFirst(
  items: HealthOverview['needs_action']['below_target'],
): HealthOverview['needs_action']['below_target'] {
  return [...items].sort((a, b) => a.pct - b.pct);
}

/**
 * Needs action section.
 *
 * @param props - See {@link HealthNeedsActionProps}
 * @example
 * const _ = true;
 */
export function HealthNeedsAction(props: HealthNeedsActionProps) {
  const { needs, target } = props;
  const [schematronNote, setSchematronNote] = useState(false);
  const [allBelow, setAllBelow] = useState(false);
  const { count, setup, line } = needsActionCount(needs);
  const below = worstFirst(needs.below_target);
  const hidden = below.length - BELOW_SHOWN;
  const shownBelow = allBelow ? below : below.slice(0, BELOW_SHOWN);
  return (
    <BetaAccordion
      id="health-act"
      kicker={SH.needsAction}
      line={line ? needsActionLine(needs.open_incidents, setup) : SH.nothing}
      tag={<BetaTag tone={count ? 'bad' : 'neutral'}>{count}</BetaTag>}
      open={props.open}
      onToggle={props.onToggle}
      edge={line ? 'bad' : 'quiet'}
      testId="health-act"
    >
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {shownBelow.map((b) => {
          const taf = b.metric_id.startsWith('taf_');
          return (
            <li
              key={`${b.icao}-${b.metric_id}`}
              className="bp-rule-top"
              style={ROW_STYLE}
              data-testid={`health-act-below-${b.icao}-${b.metric_id}`}
            >
              <span className="bp-tag bp-tone-bad" style={TAG_STYLE}>
                {SH.belowTarget}
              </span>
              <RowText
                main={
                  <>
                    <span className="bp-mono">{b.icao}</span>
                    {` · ${SH_METRIC_NAMES[b.metric_id]} ${formatPct(b.pct)}%`}
                  </>
                }
                sub={`${SH_METRIC_TIPS[b.metric_id]} ${fill(SH.targetSentence, { t: formatPct(target) })}`}
              />
              <div className="bp-actions">
                <Button
                  variant="ghost"
                  onClick={() => props.onViewFeed(b.icao, taf ? 'TAF' : 'METAR')}
                  data-testid={`health-act-feed-${b.icao}-${b.metric_id}`}
                >
                  {taf ? SH.viewTafs : SH.viewMetars}
                </Button>
                <Button
                  onClick={() => props.onOpenIncident(b.icao, b.metric_id)}
                  data-testid={`health-act-incident-${b.icao}-${b.metric_id}`}
                >
                  {SH.openIncident}
                </Button>
              </div>
            </li>
          );
        })}
        {hidden > 0 ? (
          <li className="bp-rule-top" style={ROW_STYLE}>
            <button
              type="button"
              className="bp-linkbtn bp-linkbtn--inline"
              aria-expanded={allBelow}
              onClick={() => setAllBelow((v) => !v)}
              data-testid="health-act-below-more"
            >
              {allBelow ? SH.showFewer : fill(SH.showMore, { n: hidden })}
            </button>
          </li>
        ) : null}
        {needs.stations_without_schedule > 0 ? (
          <li
            className="bp-rule-top"
            style={ROW_STYLE}
            data-testid="health-act-schedules"
          >
            <span className="bp-tag bp-tone-warn" style={TAG_STYLE}>
              {SH.setup}
            </span>
            <RowText
              main={fill(SH.noSchedule, { n: needs.stations_without_schedule })}
              sub={SH.noScheduleSub}
            />
            <div className="bp-actions">
              <Button
                variant="outline"
                onClick={props.onSetSchedules}
                data-testid="health-act-set-schedules"
              >
                {SH.setSchedules}
              </Button>
            </div>
          </li>
        ) : null}
        {needs.schematron_not_run ? (
          <li
            className="bp-rule-top"
            style={ROW_STYLE}
            data-testid="health-act-schematron"
          >
            <span className="bp-tag bp-tone-warn" style={TAG_STYLE}>
              {SH.setup}
            </span>
            <RowText
              main={fill(SH.noSchematron, { n: props.stationCount })}
              sub={SH.noSchematronSub}
            />
            <div className="bp-actions">
              <Button
                variant="outline"
                aria-expanded={schematronNote}
                onClick={() => setSchematronNote((v) => !v)}
                data-testid="health-act-schematron-btn"
              >
                {SH.turnOnSchematron}
              </Button>
            </div>
            {schematronNote ? (
              <p
                role="status"
                className="bp-panel bp-edge bp-edge-warn bp-fg-secondary"
                style={{
                  flex: '1 1 100%',
                  margin: 0,
                  padding: 'calc(10 * var(--px)) calc(12 * var(--px))',
                }}
                data-testid="health-act-schematron-note"
              >
                {SH.schematronNote}
              </p>
            ) : null}
          </li>
        ) : null}
      </ul>
      <p className="bp-foot" style={{ color: 'inherit', fontSize: '1rem' }}>
        <button
          type="button"
          className="bp-linkbtn bp-linkbtn--inline"
          onClick={props.onIncidentLog}
          data-testid="health-act-log"
        >
          {SH.incidentLog}
        </button>
      </p>
    </BetaAccordion>
  );
}
