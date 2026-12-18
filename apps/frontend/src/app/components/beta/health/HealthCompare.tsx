/**
 * Station health compare section: all metrics of one to four stations side
 * by side, with a Live feed link when one station is shown.
 * [Corpus: ui-style §Tables] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import type { HealthStation } from '@/utils/stationHealthOverviewApi';
import { formatPct, healthCell } from '@/utils/stationHealthPageCells';
import { fill, SH } from '@/utils/stationHealthPageCopy';
import { colLabel, COMPARE_COLS } from '@/utils/stationHealthPageModel';
import { fillIsolated } from './HealthBdi';
import { HEALTH_COMPARE_HEADING_ID, SCROLL_STYLE } from './healthDom';
import { HealthTd } from './HealthTableParts';

/**
 * Props for {@link HealthCompare}.
 * @example
 * const _ = true;
 */
export interface HealthCompareProps {
  /** Stations to compare, in selection order. */
  stations: readonly HealthStation[];
  /** Target percent. */
  target: number;
  /** Open the Live feed for a station. */
  onLiveFeed: (icao: string) => void;
  /** Clear the selection. */
  onClearSelection: () => void;
  /** Close the section. */
  onClose: () => void;
}

/**
 * Compare section.
 *
 * @param props - See {@link HealthCompareProps}
 * @example
 * const _ = true;
 */
export function HealthCompare({
  stations,
  target,
  onLiveFeed,
  onClearSelection,
  onClose,
}: HealthCompareProps) {
  const n = stations.length;
  return (
    <section
      aria-labelledby={HEALTH_COMPARE_HEADING_ID}
      className="bp-rule-top bp-edge bp-edge-info"
      style={{ background: 'var(--background)' }}
      data-testid="health-compare"
    >
      <div className="bp-bar">
        <h2
          id={HEALTH_COMPARE_HEADING_ID}
          style={{
            flex: '1 1 calc(200 * var(--px))',
            margin: 0,
            fontSize: '1.143rem',
            fontWeight: 600,
          }}
          tabIndex={-1}
          data-testid="health-compare-title"
        >
          {n === 1
            ? fillIsolated(
                SH.cmpOne,
                {
                  id: (stations[0] as HealthStation).icao,
                  name: (stations[0] as HealthStation).name,
                },
                ['name'],
              )
            : fill(SH.cmpMany, { n })}
        </h2>
        {n === 1 ? (
          <Button
            variant="outline"
            onClick={() => onLiveFeed((stations[0] as HealthStation).icao)}
            data-testid="health-compare-feed"
          >
            {SH.liveFeed}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          onClick={onClearSelection}
          data-testid="health-compare-clear"
        >
          {SH.clearSelection}
        </Button>
        <Button variant="outline" onClick={onClose} data-testid="health-compare-close">
          {SH.close}
        </Button>
      </div>
      <div className="bp-scroll" style={SCROLL_STYLE}>
        <table
          className="bp-t"
          style={{ minWidth: `calc(${240 + n * 170} * var(--px))` }}
        >
          <thead>
            <tr>
              <th scope="col" style={{ width: '28%' }}>
                {SH.metric}
              </th>
              {stations.map((s) => (
                <th
                  key={s.icao}
                  scope="col"
                  className="bp-n"
                  style={{ width: `${(72 / n).toFixed(2)}%` }}
                >
                  <span
                    className="bp-mono"
                    style={{
                      fontSize: '1rem',
                      fontWeight: 600,
                      color: 'var(--foreground)',
                    }}
                  >
                    {s.icao}
                  </span>
                  <bdi className="bp-sub" style={{ overflowWrap: 'anywhere' }}>
                    {s.name}
                  </bdi>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE_COLS.map((col) => (
              <tr key={col}>
                <th scope="row" className="bp-th-plain">
                  {colLabel(col)}
                </th>
                {stations.map((s) => (
                  <HealthTd
                    key={s.icao}
                    cell={healthCell(s, col, target)}
                    numeric
                    testId={`health-compare-${col}-${s.icao}`}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="bp-foot">
        <span aria-hidden="true">▼ </span>
        {fill(SH.cmpFoot, { t: formatPct(target) })}
      </p>
    </section>
  );
}
