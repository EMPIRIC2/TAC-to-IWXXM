/**
 * Station health main table: sortable headers with tooltips, a checkbox and
 * a "show all metrics" button per station, red left edge when not met.
 * [Corpus: ui-style §Tables] [Corpus: fr FR-090..FR-097]
 */

import type { HealthStation } from '@/utils/stationHealthOverviewApi';
import { healthCell } from '@/utils/stationHealthPageCells';
import { fill, SH } from '@/utils/stationHealthPageCopy';
import {
  ariaSort,
  colLabel,
  colNumeric,
  colTip,
  HEALTH_VIEWS,
  sortArrow,
  type HealthSortKey,
  type HealthView,
} from '@/utils/stationHealthPageModel';
import {
  HEALTH_SEL_TEXT_ID,
  MAX_SELECTED,
  SCROLL_STYLE,
  STATION_HIT_STYLE,
} from './healthDom';
import { HealthTd, SortButton } from './HealthTableParts';

/**
 * Props for {@link HealthTable}.
 * @example
 * const _ = true;
 */
export interface HealthTableProps {
  /** Column view. */
  view: HealthView;
  /** Rows shown. */
  rows: readonly HealthStation[];
  /** Selected ids. */
  sel: readonly string[];
  /** Sort key and direction. */
  sort: { sort: HealthSortKey; dir: 1 | -1 };
  /** Target percent. */
  target: number;
  /** Sort by a key. */
  onSort: (key: HealthSortKey) => void;
  /** Tick or untick a station. */
  onToggle: (icao: string) => void;
  /** Show all metrics of a station. */
  onShow: (icao: string) => void;
}

/**
 * Stations table.
 *
 * @param props - See {@link HealthTableProps}
 * @example
 * const _ = true;
 */
export function HealthTable({
  view,
  rows,
  sel,
  sort,
  target,
  onSort,
  onToggle,
  onShow,
}: HealthTableProps) {
  const cols = HEALTH_VIEWS[view].cols;
  const w0 = view === 'all' ? 19 : 26;
  const colW = `${((100 - w0) / cols.length).toFixed(2)}%`;
  const full = sel.length >= MAX_SELECTED;
  return (
    <div className="bp-scroll" style={SCROLL_STYLE}>
      <table
        className="bp-t"
        style={{ minWidth: `calc(${HEALTH_VIEWS[view].minW} * var(--px))` }}
        data-testid="health-table"
      >
        <thead>
          <tr>
            <th
              scope="col"
              aria-sort={ariaSort(sort, 'icao')}
              style={{ width: `${w0}%` }}
            >
              <SortButton
                label={SH.station}
                arrow={sortArrow(sort, 'icao')}
                onSort={() => onSort('icao')}
                testId="health-sort-icao"
              />
            </th>
            {cols.map((col) => (
              <th
                key={col}
                scope="col"
                className={colNumeric(col) ? 'bp-n' : undefined}
                aria-sort={ariaSort(sort, col)}
                style={{ width: colW }}
              >
                <SortButton
                  label={colLabel(col)}
                  arrow={sortArrow(sort, col)}
                  tip={colTip(col)}
                  onSort={() => onSort(col)}
                  testId={`health-sort-${col}`}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const picked = sel.includes(s.icao);
            return (
              <tr
                key={s.icao}
                className={picked ? 'bp-row-sel' : undefined}
                data-testid={`health-row-${s.icao}`}
                data-met={s.wmo_met}
              >
                <th
                  scope="row"
                  style={
                    s.wmo_met
                      ? undefined
                      : { boxShadow: 'inset 4px 0 0 var(--error-solid)' }
                  }
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'calc(12 * var(--px))',
                      minWidth: 0,
                    }}
                  >
                    <input
                      className="bp-ck"
                      type="checkbox"
                      checked={picked}
                      disabled={full && !picked}
                      aria-describedby={
                        full && !picked ? HEALTH_SEL_TEXT_ID : undefined
                      }
                      onChange={() => onToggle(s.icao)}
                      aria-label={fill(SH.selectToCompare, { id: s.icao })}
                      data-testid={`health-select-${s.icao}`}
                    />
                    <button
                      type="button"
                      className="bp-stb"
                      style={STATION_HIT_STYLE}
                      onClick={() => onShow(s.icao)}
                      aria-label={fill(SH.showAll, { id: s.icao, name: s.name })}
                      data-testid={`health-station-${s.icao}`}
                    >
                      <span className="bp-stid">{s.icao}</span>
                      <span className="bp-sub">
                        <bdi>{[s.name, s.country].filter(Boolean).join(' · ')}</bdi>
                      </span>
                    </button>
                  </div>
                </th>
                {cols.map((col) => (
                  <HealthTd
                    key={col}
                    cell={healthCell(s, col, target)}
                    numeric={colNumeric(col)}
                    testId={`health-cell-${s.icao}-${col}`}
                  />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
