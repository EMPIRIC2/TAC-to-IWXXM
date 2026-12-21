/**
 * Station health stations panel: search, status, column views, selection,
 * the compare section slot, the sortable table and its foot.
 * [Corpus: ui-style §Tables] [Corpus: fr FR-090..FR-097]
 */

import type { ReactNode } from 'react';

import { Button } from '@/app/components/ui/button';
import type { HealthStation } from '@/utils/stationHealthOverviewApi';
import { compareLabel, footText, selectionText } from '@/utils/stationHealthPageCells';
import { SH } from '@/utils/stationHealthPageCopy';
import {
  STATUS_ORDER,
  VIEW_ORDER,
  type HealthSortKey,
  type HealthStatus,
  type HealthView,
} from '@/utils/stationHealthPageModel';
import { BetaSegGroup } from '../BetaPrimitives';
import { HEALTH_SEL_TEXT_ID, HEALTH_STATIONS_ID } from './healthDom';
import { HealthTable } from './HealthTable';

/**
 * Props for {@link HealthStations}.
 * @example
 * const _ = true;
 */
export interface HealthStationsProps {
  /** Search text. */
  q: string;
  /** Change the search. */
  onQ: (value: string) => void;
  /** Status choice. */
  status: HealthStatus;
  /** Change the status. */
  onStatus: (value: HealthStatus) => void;
  /** Column view. */
  view: HealthView;
  /** Change the view. */
  onView: (value: HealthView) => void;
  /** Whether any filter, status or search is set. */
  anyFilter: boolean;
  /** Clear filters, status and search. */
  onClear: () => void;
  /** Selected ids. */
  sel: readonly string[];
  /** Tick or untick a station. */
  onToggle: (icao: string) => void;
  /** Show all metrics of a station. */
  onShow: (icao: string) => void;
  /** Open the compare section. */
  onCompare: () => void;
  /** Compare section, when open. */
  compare: ReactNode;
  /** Rows shown. */
  rows: readonly HealthStation[];
  /** Number of all stations. */
  total: number;
  /** Sort key and direction. */
  sort: { sort: HealthSortKey; dir: 1 | -1 };
  /** Sort by a key. */
  onSort: (key: HealthSortKey) => void;
  /** Target percent. */
  target: number;
  /** Target to-do note. */
  targetNote: string;
  /** Export the rows as CSV. */
  onExport: () => void;
}

/**
 * Stations panel.
 *
 * @param props - See {@link HealthStationsProps}
 * @example
 * const _ = true;
 */
export function HealthStations(props: HealthStationsProps) {
  const { sel } = props;
  return (
    <section
      id={HEALTH_STATIONS_ID}
      tabIndex={-1}
      aria-label={SH.stations}
      className="bp-panel"
      style={{ minWidth: 0 }}
      data-testid="health-stations"
    >
      <div className="bp-bar">
        <input
          className="bp-in"
          type="search"
          aria-label={SH.search}
          placeholder={SH.searchPlaceholder}
          value={props.q}
          onChange={(e) => props.onQ(e.target.value)}
          style={{ width: 'calc(220 * var(--px))' }}
          data-testid="health-search"
        />
        <select
          className="bp-in bp-in--auto"
          aria-label={SH.showStations}
          value={props.status}
          onChange={(e) => props.onStatus(e.target.value as HealthStatus)}
          data-testid="health-status"
        >
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {SH.statuses[s]}
            </option>
          ))}
        </select>
        <BetaSegGroup
          label={SH.columns}
          options={VIEW_ORDER.map((v) => ({ value: v, label: SH.views[v] }))}
          value={props.view}
          onChange={props.onView}
          testIdPrefix="health-view"
        />
        {props.anyFilter ? (
          <button
            type="button"
            className="bp-linkbtn"
            onClick={props.onClear}
            data-testid="health-clear"
          >
            {SH.clear}
          </button>
        ) : null}
        <span className="bp-grow" />
        <span
          className="bp-small"
          id={HEALTH_SEL_TEXT_ID}
          data-testid="health-sel-text"
        >
          {selectionText(sel.length)}
        </span>
        <Button
          disabled={sel.length < 1}
          onClick={props.onCompare}
          data-testid="health-compare-open"
        >
          {compareLabel(sel)}
        </Button>
      </div>
      {props.compare}
      <HealthTable
        view={props.view}
        rows={props.rows}
        sel={sel}
        sort={props.sort}
        target={props.target}
        onSort={props.onSort}
        onToggle={props.onToggle}
        onShow={props.onShow}
      />
      {props.rows.length === 0 ? (
        <p className="bp-empty" data-testid="health-empty">
          {SH.noRows}{' '}
          <button
            type="button"
            className="bp-linkbtn bp-linkbtn--inline"
            onClick={props.onClear}
            data-testid="health-empty-clear"
          >
            {SH.clearFilters}
          </button>
        </p>
      ) : null}
      <div
        className="bp-rule-top bp-small"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'calc(4 * var(--px)) calc(16 * var(--px))',
          padding: 'calc(6 * var(--px)) calc(16 * var(--px))',
        }}
      >
        <span style={{ flex: '1 1 calc(320 * var(--px))' }} data-testid="health-foot">
          {footText(
            props.rows.length,
            props.total,
            props.sort.sort === 'rank',
            props.target,
            props.targetNote,
          )}
        </span>
        <Button
          variant="ghost"
          onClick={props.onExport}
          data-testid="health-export-csv"
        >
          {SH.exportCsv}
        </Button>
      </div>
    </section>
  );
}
